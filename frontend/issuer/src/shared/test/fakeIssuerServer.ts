import type { TestContext } from "node:test";
import { cleanup } from "@testing-library/react";
import { queryClient } from "@/shared/api/session";

export type Handler = (request: Request) => Promise<Response> | Response;

const FAR_FUTURE = "2099-01-01T00:00:00Z";

// 테스트 전용. 로그인·로그아웃은 바로 답하고(만료 시각·지연은 계정별로 바꿀 수 있다), 나머지 경로는 테스트가 정한 대로 답한다.
export function fakeIssuerServer(
  t: TestContext,
  routes: Record<string, Handler>,
  login: Record<string, { expiresAt?: string; wait?: Promise<void> }> = {},
) {
  t.after(() => {
    cleanup();
    queryClient.clear();
  });
  t.mock.method(globalThis, "fetch", async (request: Request) => {
    const { pathname } = new URL(request.url);
    if (pathname.endsWith("/auth/login")) {
      const { loginId } = (await request.json()) as { loginId: string };
      await login[loginId]?.wait;
      return Response.json({
        accessToken: `test-${loginId}`,
        expiresAt: login[loginId]?.expiresAt ?? FAR_FUTURE,
      });
    }
    if (pathname.endsWith("/auth/logout"))
      return new Response(null, { status: 204 });
    const key = `${request.method} ${pathname.replace(/^.*\/api\/v1/, "")}`;
    const handler = routes[key];
    if (!handler) return Response.json({ code: "COMMON-004" }, { status: 404 });
    return handler(request);
  });
}
