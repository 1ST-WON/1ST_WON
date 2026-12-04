import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { test } from "node:test";
import { app } from "./index";
import { decodePortalJson } from "@/shared/api/portal-json";

test("모의 세션, 조회, 변경, 로그아웃", async (context) => {
  delete process.env.BACKEND_API_URL;
  const server = app.listen(0, "127.0.0.1");
  context.after(() => server.close());
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address === "object");
  const base = `http://127.0.0.1:${address.port}`;
  const login = (password: string) =>
    fetch(`${base}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ employeeId: "admin", password }),
    });
  const call = (
    kind: "read" | "action",
    name: string,
    args: unknown[],
    cookie?: string,
  ) => {
    const body = new FormData();
    body.set(
      "payload",
      JSON.stringify({ name, args: args.map((value) => ({ value })) }),
    );
    return fetch(`${base}/api/portal/${kind}`, {
      method: "POST",
      headers: cookie ? { Cookie: cookie } : {},
      body,
    });
  };

  assert.equal((await login("invalid")).status, 401);
  const signedIn = await login("1234");
  assert.equal(signedIn.status, 204);
  const sessionHeader = signedIn.headers.get("Set-Cookie");
  assert.match(sessionHeader ?? "", /HttpOnly/);
  const cookie = sessionHeader?.split(";")[0];
  assert.ok(cookie);

  const companyId = "ER-2026-0158";
  const getCompany = "features/companies/store/getCompany";
  assert.equal((await call("read", getCompany, [companyId])).status, 401);
  assert.equal(
    (await call("read", getCompany, [companyId], cookie + "a")).status,
    401,
  );
  assert.equal((await call("read", "constructor", [], cookie)).status, 404);
  const saved = await call(
    "action",
    "features/companies/actions/saveMemoAction",
    [companyId, "React 이관 테스트"],
    cookie,
  );
  assert.equal(saved.status, 200);
  assert.equal((await saved.json()).value.ok, true);
  const company = await call("read", getCompany, [companyId], cookie);
  assert.equal(company.status, 200);
  assert.match(await company.text(), /React 이관 테스트/);

  const rounds = await call(
    "read",
    "features/distribution/store/searchRounds",
    [{ page: 1, size: 10 }, "payout"],
    cookie,
  );
  assert.equal(rounds.status, 200);
  const data = decodePortalJson(await rounds.text()).value;
  assert.ok(data.items.length > 0);
  assert.equal(typeof data.items[0].paidWon, "bigint");

  const logout = await fetch(`${base}/api/auth/logout`, {
    method: "POST",
    headers: { Cookie: cookie },
  });
  assert.equal(logout.status, 204);
  assert.match(logout.headers.get("Set-Cookie") ?? "", /Max-Age=0/);
  const session = await fetch(`${base}/api/portal/session`);
  assert.deepEqual(await session.json(), { authenticated: false });
});

test("Broker JWT 인증 요청과 로그아웃 계약", async (context) => {
  const loginBodies: unknown[] = [];
  const logoutTokens: (string | undefined)[] = [];
  const backend = createServer(async (request, response) => {
    if (
      request.method === "POST" &&
      request.url === "/api/v1/broker/auth/login"
    ) {
      let body = "";
      for await (const piece of request) body += piece.toString();
      loginBodies.push(JSON.parse(body));
      response.writeHead(200, { "Content-Type": "application/json" }).end(
        JSON.stringify({
          accessToken: "fake-broker-jwt",
          expiresAt: new Date(Date.now() + 60_000).toISOString(),
        }),
      );
    } else if (
      request.method === "POST" &&
      request.url === "/api/v1/broker/auth/logout"
    ) {
      logoutTokens.push(request.headers.authorization);
      response.writeHead(204).end();
    } else {
      response.writeHead(404).end();
    }
  });
  backend.listen(0, "127.0.0.1");
  context.after(() => backend.close());
  await once(backend, "listening");
  const backendAddress = backend.address();
  assert.ok(backendAddress && typeof backendAddress === "object");
  process.env.BACKEND_API_URL = `http://127.0.0.1:${backendAddress.port}`;
  context.after(() => {
    delete process.env.BACKEND_API_URL;
  });

  const server = app.listen(0, "127.0.0.1");
  context.after(() => server.close());
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address === "object");
  const base = `http://127.0.0.1:${address.port}`;
  const login = await fetch(`${base}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      employeeId: " broker-test ",
      password: "test-only",
    }),
  });
  assert.equal(login.status, 204);
  assert.deepEqual(loginBodies, [
    { loginId: "broker-test", password: "test-only" },
  ]);
  const cookie = login.headers.get("Set-Cookie")?.split(";")[0];
  assert.ok(cookie);
  assert.equal(await login.text(), "");
  const logout = await fetch(`${base}/api/auth/logout`, {
    method: "POST",
    headers: { Cookie: cookie },
  });
  assert.equal(logout.status, 204);
  assert.deepEqual(logoutTokens, ["Bearer fake-broker-jwt"]);
});
