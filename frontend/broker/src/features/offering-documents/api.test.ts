import assert from "node:assert/strict";
import { test } from "node:test";
import { BrokerApiError } from "../../shared/api/require-data";

test("신고 PDF를 multipart로 전송하고 서버 버전으로 상품을 공개한다", async (t) => {
  // given
  const NativeRequest = globalThis.Request;
  const id = "00000000-0000-4000-8000-000000000001";
  const base = "/api/v1/offerings";
  const signal = new AbortController().signal;
  const filingFile = new File(["%PDF-report"], "report.pdf", {
    type: "application/pdf",
  });
  const disclosureFile = new File(["%PDF-disclosure"], "disclosure.pdf", {
    type: "application/pdf",
  });
  const filings: {
    key: string | null;
    report: string;
    disclosure: string;
    parts: string[];
  }[] = [];
  const publications: { key: string | null; version: number }[] = [];
  const requests: string[] = [];
  let denyFile = false;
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
    requests.push(`${request.method} ${url.pathname}${url.search}`);

    if (request.method === "POST" && url.pathname.endsWith("/filing-results")) {
      assert.match(
        request.headers.get("Content-Type") ?? "",
        /^multipart\/form-data; boundary=/,
      );
      const body = await request.formData();
      const report = body.get("filing");
      const disclosure = body.get("disclosure");
      assert.ok(report instanceof File && disclosure instanceof File);
      if (!(await report.text()).startsWith("%PDF")) {
        return Response.json(
          { code: "COMMON-001", detail: "PDF 형식이 아닙니다." },
          { status: 400 },
        );
      }
      filings.push({
        key: request.headers.get("Idempotency-Key"),
        report: await report.text(),
        disclosure: await disclosure.text(),
        parts: [...body.keys()],
      });
      return Response.json({
        offeringId: id,
        status: "FILING_APPROVED",
        registeredAt: "2026-12-06T09:00:00Z",
      });
    }
    if (request.method === "POST" && url.pathname.endsWith("/publications")) {
      const { expectedVersion } = await request.json();
      publications.push({
        key: request.headers.get("Idempotency-Key"),
        version: expectedVersion,
      });
      if (expectedVersion !== 7) {
        return Response.json(
          { code: "COMMON-005", detail: "공모 상태나 버전이 바뀌었습니다." },
          { status: 409 },
        );
      }
      return Response.json({ offeringId: id, status: "PUBLISHED" });
    }
    if (
      url.pathname.endsWith("/attachments/FILING") ||
      url.pathname.endsWith("/file")
    ) {
      if (denyFile)
        return Response.json(
          { code: "COMMON-003", detail: "직원 권한이 필요합니다." },
          { status: 403 },
        );
      return new Response("%PDF-download", {
        headers: { "Content-Type": "application/pdf" },
      });
    }
    if (
      url.pathname === `${base}/filing-results` ||
      url.pathname === `${base}/publications`
    ) {
      return Response.json({
        items: [{ offeringId: id }],
        page: 0,
        size: 20,
        totalCount: 1,
      });
    }
    if (url.pathname.endsWith("/publications")) {
      return Response.json({
        offeringId: id,
        status: "FILING_APPROVED",
        version: 7,
      });
    }
    assert.equal(url.pathname, `${base}/${id}/filing-results`);
    return Response.json({ offeringId: id, submissionStatus: "PENDING" });
  });
  const { signInBroker } = await import("../../shared/api/browser-auth");
  const api = await import("./api");
  await signInBroker("test-staff", "test-password");

  // when
  const filingList = await api.listFilings(
    { status: "PENDING", page: 0, size: 20 },
    signal,
  );
  const filing = await api.getFiling(id, signal);
  const publicationList = await api.listPublications(
    { status: "READY", page: 0, size: 20 },
    signal,
  );
  const publication = await api.getPublication(id, signal);
  const first = await api.uploadFiling(id, "filing-key", {
    filing: filingFile,
    disclosure: disclosureFile,
  });
  const replay = await api.uploadFiling(id, "filing-key", {
    filing: filingFile,
    disclosure: disclosureFile,
  });
  const published = await api.publishOffering(
    id,
    "publish-key",
    publication.version ?? -1,
  );
  const file = await api.getFilingPdf(id, "FILING");
  const disclosure = await api.getDisclosurePdf(id);

  // then
  assert.deepEqual(
    [
      filingList.items?.[0]?.offeringId,
      filing.offeringId,
      publicationList.items?.[0]?.offeringId,
    ],
    [id, id, id],
  );
  assert.equal(first.registeredAt, "2026-12-06T09:00:00Z");
  assert.deepEqual(replay, first);
  assert.equal(filings.length, 2);
  assert.deepEqual(filings[0], {
    key: "filing-key",
    report: "%PDF-report",
    disclosure: "%PDF-disclosure",
    parts: ["filing", "disclosure"],
  });
  assert.deepEqual(filings[1], filings[0]);
  assert.equal(published.status, "PUBLISHED");
  assert.deepEqual(publications[0], { key: "publish-key", version: 7 });
  assert.equal(file.type, "application/pdf");
  assert.equal(await disclosure.text(), "%PDF-download");
  assert.ok(
    requests.includes(
      `GET ${base}/filing-results?status=PENDING&page=0&size=20`,
    ),
  );
  assert.ok(
    requests.includes(`GET ${base}/publications?status=READY&page=0&size=20`),
  );

  await assert.rejects(
    api.uploadFiling(id, "bad-pdf", {
      filing: new File(["plain text"], "invalid.pdf", {
        type: "application/pdf",
      }),
      disclosure: disclosureFile,
    }),
    (error) => error instanceof BrokerApiError && error.status === 400,
  );
  await assert.rejects(
    api.publishOffering(id, "stale-publish-key", 6),
    (error) =>
      error instanceof BrokerApiError &&
      error.status === 409 &&
      error.code === "COMMON-005",
  );
  denyFile = true;
  await assert.rejects(
    api.getFilingPdf(id),
    (error) =>
      error instanceof BrokerApiError &&
      error.status === 403 &&
      error.code === "COMMON-003",
  );
});
