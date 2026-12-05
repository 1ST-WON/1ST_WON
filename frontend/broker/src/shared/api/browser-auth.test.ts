import assert from "node:assert/strict";
import { test } from "node:test";

test("동시 Access Token 만료 시 한 번만 갱신하고 변경 요청의 멱등 키를 유지한다", async (t) => {
  // given
  const NativeRequest = globalThis.Request;
  const expiry = "2099-01-01T00:00:00Z";
  let refreshes = 0;
  const requests: Array<{ token: string | null; key: string | null }> = [];
  t.mock.method(
    globalThis,
    "Request",
    class extends NativeRequest {
      constructor(input: RequestInfo | URL, init?: RequestInit) {
        super(
          typeof input === "string"
            ? new URL(input, "http://localhost:3002")
            : input,
          init,
        );
      }
    },
  );
  t.mock.method(globalThis, "fetch", async (request: Request) => {
    const path = new URL(request.url).pathname;
    if (path.endsWith("/auth/login")) {
      return Response.json({ accessToken: "test-old", expiresAt: expiry });
    }
    if (path.endsWith("/auth/refresh")) {
      refreshes++;
      return Response.json({ accessToken: "test-new", expiresAt: expiry });
    }
    const token = request.headers.get("Authorization");
    requests.push({ token, key: request.headers.get("Idempotency-Key") });
    if (token === "Bearer test-old") {
      return Response.json({ code: "AUTH-005" }, { status: 401 });
    }
    return Response.json({ companyId: "test-company" }, { status: 202 });
  });
  const { brokerApi, signInBroker } = await import("./browser-auth");
  await signInBroker("test-staff", "test-password");
  const decide = (key: string) =>
    brokerApi.POST("/api/v1/companies/{id}/registration-decisions", {
      params: {
        path: { id: "test-company" },
        header: { "Idempotency-Key": key },
      },
      body: { decision: "APPROVED", requestedAt: expiry },
    });

  // when
  const results = await Promise.all([decide("first"), decide("second")]);

  // then
  assert.deepEqual(
    results.map(({ response }) => response.status),
    [202, 202],
  );
  assert.equal(refreshes, 1);
  assert.deepEqual(
    requests
      .filter(({ token }) => token === "Bearer test-new")
      .map(({ key }) => key)
      .sort(),
    ["first", "second"],
  );
});
