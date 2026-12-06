import assert from "node:assert/strict";
import { test } from "node:test";
import { BrokerApiError } from "../../shared/api/require-data";

test("발행 신청 목록 필터와 결정의 멱등 키를 실제 API 계약으로 보낸다", async (t) => {
  // given
  const NativeRequest = globalThis.Request;
  const base = "/api/v1/issuance-applications";
  const id = "00000000-0000-4000-8000-000000000001";
  const requests: Array<{ key: string | null; body: unknown }> = [];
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
    const url = new URL(request.url);
    if (url.pathname.endsWith("/auth/login")) {
      return Response.json({
        accessToken: "test-staff",
        expiresAt: "2099-01-01T00:00:00Z",
      });
    }
    assert.equal(request.headers.get("Authorization"), "Bearer test-staff");
    if (url.pathname === base) {
      assert.equal(url.searchParams.get("status"), "SUBMITTED");
      assert.equal(url.searchParams.get("page"), "0");
      return Response.json({
        items: [{ applicationId: id, status: "SUBMITTED" }],
        page: 0,
        size: 20,
        totalCount: 1,
      });
    }
    assert.equal(url.pathname, `${base}/${id}/decisions`);
    const key = request.headers.get("Idempotency-Key");
    requests.push({ key, body: await request.json() });
    if (requests.length === 1) throw new TypeError("응답 연결 끊김");
    if (key === "new-key") {
      return Response.json(
        { code: "COMMON-007", detail: "이미 처리한 신청입니다." },
        { status: 422 },
      );
    }
    return Response.json({ applicationId: id, status: "APPROVED" });
  });
  const { signInBroker } = await import("../../shared/api/browser-auth");
  const api = await import("./api");
  await signInBroker("test-staff", "test-password");
  const input = { decision: "APPROVED" } as const;

  // when
  const list = await api.listIssuanceRequests(
    { status: "SUBMITTED", page: 0, size: 20 },
    new AbortController().signal,
  );
  await assert.rejects(
    api.decideIssuanceRequest(id, "same-key", input),
    TypeError,
  );
  const decided = await api.decideIssuanceRequest(id, "same-key", input);

  // then
  assert.equal(list.items[0].applicationId, id);
  assert.equal(decided.status, "APPROVED");
  assert.deepEqual(requests, [
    { key: "same-key", body: input },
    { key: "same-key", body: input },
  ]);
  await assert.rejects(
    api.decideIssuanceRequest(id, "new-key", input),
    (error) =>
      error instanceof BrokerApiError &&
      error.status === 422 &&
      error.code === "COMMON-007",
  );
});
