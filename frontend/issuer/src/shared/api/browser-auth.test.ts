import assert from "node:assert/strict";
import { test } from "node:test";
import { installMemorySessionStorage } from "@/shared/test/memorySessionStorage";
import { ApiError, AUTH_REQUIRED, toApiError } from "./errors";

test("A가 로그아웃하고 B가 로그인한 뒤 A의 늦은 응답이 와도 B의 캐시와 화면에 들어가지 않는다", async (t) => {
  // given
  const NativeRequest = globalThis.Request;
  t.mock.method(
    globalThis,
    "Request",
    class extends NativeRequest {
      constructor(input: RequestInfo | URL, init?: RequestInit) {
        super(
          typeof input === "string"
            ? new URL(input, "http://localhost:3001")
            : input,
          init,
        );
      }
    },
  );
  const store = installMemorySessionStorage(t, [
    ["issuer.docs.project-a", "[]"],
  ]);
  const expiresAt = "2099-01-01T00:00:00Z";
  const lateForA = Promise.withResolvers<void>();
  const page = (name: string) => ({
    items: [{ companyId: `test-${name}`, name, status: "APPROVED" }],
    page: 0,
    size: 100,
    totalCount: 1,
  });
  t.mock.method(globalThis, "fetch", async (request: Request) => {
    const path = new URL(request.url).pathname;
    if (path.endsWith("/auth/login")) {
      const { loginId } = (await request.json()) as { loginId: string };
      return Response.json({ accessToken: `test-${loginId}`, expiresAt });
    }
    if (path.endsWith("/auth/logout"))
      return new Response(null, { status: 204 });
    return request.headers.get("Authorization") === "Bearer test-usera"
      ? lateForA.promise.then(() => Response.json(page("A")))
      : Response.json(page("B"));
  });
  const { issuerApi, signInIssuer, signOutIssuer, SIGNED_IN_BEFORE_KEY } =
    await import("./browser-auth");
  const { queryClient } = await import("./session");
  const companies = () =>
    queryClient.fetchQuery({
      queryKey: ["companies"],
      queryFn: async () => {
        const { data, error, response } =
          await issuerApi.GET("/api/v1/companies");
        if (!data) throw toApiError(response, error);
        return data;
      },
    });
  await signInIssuer("usera", "test-password1");
  const cachedByA = companies().catch((error: unknown) => error);
  const directByA = issuerApi
    .GET("/api/v1/companies")
    .catch((error: unknown) => error);

  // when
  await signOutIssuer();
  await signInIssuer("userb", "test-password1");
  lateForA.resolve();
  const [cachedResult, directResult] = await Promise.all([
    cachedByA,
    directByA,
  ]);
  const bResult = await companies();

  // then
  assert.ok(cachedResult instanceof Error);
  assert.ok(directResult instanceof ApiError);
  assert.equal(directResult.code, AUTH_REQUIRED);
  assert.deepEqual(
    bResult.items.map((item) => item.name),
    ["B"],
  );
  assert.deepEqual(
    queryClient.getQueryData<typeof bResult>(["companies"])?.items,
    bResult.items,
  );
  assert.deepEqual([...store.keys()], [SIGNED_IN_BEFORE_KEY]);
});
