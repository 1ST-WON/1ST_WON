import assert from "node:assert/strict";
import { test } from "node:test";
import { BrokerApiError } from "../../shared/api/require-data";

test("사업 심사 접수 후 상세 링크와 결정 재요청의 멱등 키를 확인한다", async (t) => {
  // given
  const nativeRequest = globalThis.Request;
  const id = "00000000-0000-4000-8000-000000000001";
  const supplementId = "00000000-0000-4000-8000-000000000002";
  const reviewPath = `/api/v1/project-reviews/${id}`;
  const review = {
    reviewId: id,
    projectId: id,
    status: "RECEIVED",
    documentRefs: [],
  };
  const requests: Array<{ path: string; key: string | null; body: unknown }> =
    [];
  let received = false;
  let forbidden = false;
  const projectLookups: string[] = [];
  t.mock.method(
    globalThis,
    "Request",
    class extends nativeRequest {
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
    if (request.method === "POST") {
      requests.push({
        path: url.pathname,
        key: request.headers.get("Idempotency-Key"),
        body: await request.json(),
      });
      received = true;
      if (requests.length === 1) throw new TypeError("응답 연결 끊김");
      return Response.json(
        { reviewId: url.pathname.split("/")[4], status: "RECEIVED" },
        { status: 202 },
      );
    }
    if (forbidden) {
      return Response.json(
        { code: "COMMON-003", detail: "직원 권한이 필요합니다." },
        { status: 403 },
      );
    }
    if (url.searchParams.get("includeProject") === "true") {
      projectLookups.push(url.pathname);
      return Response.json({ code: "COMMON-009" }, { status: 503 });
    }
    if (url.pathname === "/api/v1/project-reviews") {
      assert.equal(url.searchParams.get("status"), "RECEIVED");
      return Response.json({
        items: [review],
        page: 0,
        size: 20,
        totalCount: 1,
      });
    }
    assert.equal(url.pathname, reviewPath);
    return Response.json(
      received
        ? review
        : {
            ...review,
            _links: {
              decide: { method: "POST", href: `${reviewPath}/decisions` },
            },
          },
    );
  });
  const { signInBroker } = await import("../../shared/api/browser-auth");
  const { canDecideReview, getReview, listReviews, submitReview } =
    await import("./api");
  await signInBroker("test-staff", "test-password");
  const signal = new AbortController().signal;
  const decision = {
    kind: "decision",
    body: { decision: "REJECTED", reason: "심사 조건 미충족" },
  } as const;

  // when
  const list = await listReviews(
    { status: "RECEIVED", page: 0, size: 20, includeProject: true },
    signal,
  );
  const before = await getReview(id, signal, true);
  await assert.rejects(submitReview(id, "first-key", decision), TypeError);
  const accepted = await submitReview(id, "first-key", decision);
  const after = await getReview(id, signal);
  await submitReview(supplementId, "supplement-key", {
    kind: "supplement",
    body: { missingDocumentTypes: ["BUSINESS_PLAN"], reason: "최신 자료 제출" },
  });
  forbidden = true;

  // then
  assert.deepEqual(projectLookups, ["/api/v1/project-reviews", reviewPath]);
  assert.equal(list.items[0].reviewId, id);
  assert.equal(canDecideReview(before), true);
  assert.equal(accepted.reviewId, id);
  assert.equal(after.status, "RECEIVED");
  assert.equal(canDecideReview(after), false);
  assert.deepEqual(requests, [
    { path: `${reviewPath}/decisions`, key: "first-key", body: decision.body },
    { path: `${reviewPath}/decisions`, key: "first-key", body: decision.body },
    {
      path: `/api/v1/project-reviews/${supplementId}/supplement-requests`,
      key: "supplement-key",
      body: {
        missingDocumentTypes: ["BUSINESS_PLAN"],
        reason: "최신 자료 제출",
      },
    },
  ]);
  await assert.rejects(
    getReview(id, signal),
    (error) =>
      error instanceof BrokerApiError &&
      error.status === 403 &&
      error.code === "COMMON-003",
  );
});
