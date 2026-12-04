import { decodePortalJson, encodePortalJson } from "@/shared/api/portal-json";
import express, {
  type Request as ExpressRequest,
  type Response as ExpressResponse,
} from "express";
import { actions } from "./actions";
import { reads } from "./reads";
import { routes } from "./routes";
import { requestSession } from "@/shared/lib/request-session";
import { decodeSession, SESSION_COOKIE } from "@/shared/lib/session";
import { problem } from "@/shared/lib/problem";

export const app = express();
app.disable("x-powered-by");
app.use("/api", express.raw({ type: () => true, limit: "21mb" }));
app.use("/api", (req, res, next) => {
  if (
    req.headers.origin &&
    req.headers.origin !==
      (process.env.PORTAL_ORIGIN ?? "http://localhost:3002")
  ) {
    res.sendStatus(403);
    return;
  }
  const cookie = req.headers.cookie
    ?.split(/;\s*/)
    .find((part) => part.startsWith(`${SESSION_COOKIE}=`));
  let session: string | undefined;
  try {
    session = cookie
      ? decodeSession(
          decodeURIComponent(cookie.slice(SESSION_COOKIE.length + 1)),
        )
      : undefined;
  } catch {
    session = undefined;
  }
  res.set("Cache-Control", "no-store");
  requestSession.run(session, next);
});

function webRequest(req: ExpressRequest) {
  const headers = new Headers();
  for (const [name, value] of Object.entries(req.headers)) {
    if (value !== undefined)
      headers.set(name, Array.isArray(value) ? value.join(", ") : value);
  }
  const body =
    Buffer.isBuffer(req.body) && req.method !== "GET" && req.method !== "HEAD"
      ? new Uint8Array(req.body)
      : undefined;
  return new Request(new URL(req.originalUrl, "http://localhost"), {
    method: req.method,
    headers,
    body,
  });
}

async function send(res: ExpressResponse, response: Response) {
  res.status(response.status);
  for (const [key, value] of response.headers) res.setHeader(key, value);
  res.end(
    response.body ? Buffer.from(await response.arrayBuffer()) : undefined,
  );
}

app.get("/api/portal/session", (_req, res) => {
  res.json({ authenticated: Boolean(requestSession.getStore()) });
});

type Argument = { value?: unknown; form?: number };

for (const [endpoint, operations] of [
  ["read", reads],
  ["action", actions],
] as const) {
  app.post(`/api/portal/${endpoint}`, async (req, res) => {
    if (!Boolean(requestSession.getStore())) {
      await send(
        res,
        problem(401, "로그인이 필요합니다.", req.path, "COMMON-002"),
      );
      return;
    }
    let operation: (...args: unknown[]) => unknown;
    let args: unknown[];
    try {
      const data = await webRequest(req).formData();
      const payload = decodePortalJson(String(data.get("payload"))) as {
        name: string;
        args: Argument[];
      };
      if (!Object.hasOwn(operations, payload.name)) {
        await send(
          res,
          problem(404, "요청한 기능이 없습니다.", req.path, "COMMON-004"),
        );
        return;
      }
      operation = operations[payload.name as keyof typeof operations] as (
        ...args: unknown[]
      ) => unknown;
      args = payload.args.map((arg, index) => {
        if (arg.form !== index) return arg.value;
        const form = new FormData();
        const prefix = `arg${index}:`;
        for (const [key, value] of data)
          if (key.startsWith(prefix))
            form.append(key.slice(prefix.length), value);
        return form;
      });
    } catch {
      await send(
        res,
        problem(400, "요청 형식이 올바르지 않습니다.", req.path, "COMMON-001"),
      );
      return;
    }
    res
      .type("json")
      .send(encodePortalJson({ value: await operation(...args) }));
  });
}

for (const [method, path, handler] of routes) {
  const route = method.toLowerCase() as
    "get" | "post" | "patch" | "put" | "delete";
  app[route](path, async (req, res) => {
    const run = handler as (
      request: Request,
      context: { params: Promise<Record<string, string>> },
    ) => Promise<Response>;
    await send(
      res,
      await run(webRequest(req), { params: Promise.resolve(req.params) }),
    );
  });
}

app.use("/api", (req, res) =>
  send(res, problem(404, "요청한 API가 없습니다.", req.path, "COMMON-004")),
);
app.use(
  (
    error: unknown,
    req: ExpressRequest,
    res: ExpressResponse,
    _next: express.NextFunction,
  ) => {
    const tooLarge =
      typeof error === "object" &&
      error !== null &&
      "status" in error &&
      error.status === 413;
    if (!tooLarge)
      console.error(
        "Portal API error",
        req.method,
        req.path,
        error instanceof Error ? error.name : "",
      );
    return send(
      res,
      problem(
        tooLarge ? 413 : 500,
        tooLarge ? "첨부 용량이 너무 큽니다." : "서버 오류가 발생했습니다.",
        req.path,
        "COMMON-001",
      ),
    );
  },
);
