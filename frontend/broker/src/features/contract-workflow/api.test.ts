import assert from "node:assert/strict";
import { test } from "node:test";
import type { OfferingInput } from "./api";

test("등록한 PDF ID로 계약을 제안하고 공모 조건은 원화와 좌수를 문자열로 보낸다", async (t) => {
  // given
  const NativeRequest = globalThis.Request;
  const applicationId = "00000000-0000-4000-8000-000000000001";
  const contractDocumentId = "00000000-0000-4000-8000-000000000002";
  const contractId = "00000000-0000-4000-8000-000000000003";
  const offeringId = "00000000-0000-4000-8000-000000000004";
  const requests: { path: string; key: string | null; body: unknown }[] = [];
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
    let body: unknown;
    if (url.pathname.endsWith("/contract-documents")) {
      const form = await request.formData();
      const file = form.get("file");
      assert.ok(file instanceof File);
      body = await file.text();
    } else if (request.method === "POST") {
      body = await request.json();
    }
    requests.push({
      path: url.pathname,
      key: request.headers.get("Idempotency-Key"),
      body,
    });
    if (url.pathname.endsWith("/contract-documents"))
      return Response.json({ contractDocumentId }, { status: 201 });
    if (url.pathname.endsWith("/contracts"))
      return Response.json(
        { contractId, version: 0, status: "PROPOSED" },
        { status: 201 },
      );
    if (url.pathname.endsWith("/pdf"))
      return new Response("%PDF-example", {
        headers: { "Content-Type": "application/pdf" },
      });
    return Response.json(
      { offeringId, status: "DRAFT", version: 0 },
      { status: 201 },
    );
  });
  const { signInBroker } = await import("../../shared/api/browser-auth");
  const api = await import("./api");
  await signInBroker("test-staff", "test-password");
  const file = new File(["%PDF-example"], "contract.pdf", {
    type: "application/pdf",
  });
  const offering: OfferingInput = {
    applicationId,
    title: "시연",
    targetQuantity: "10000",
    unitPrice: "10000",
    subscriptionLimit: "3000",
    marginRateBps: 10000,
    opensAt: "2027-01-10T00:00:00Z",
    closesAt: "2027-01-20T00:00:00Z",
  };

  // when
  const proposed = await api.proposePdfContract(
    applicationId,
    "pdf-key",
    "proposal-key",
    { file, version: 0 },
  );
  const downloaded = await api.getContractPdf(
    applicationId,
    proposed.contractId,
  );
  const created = await api.createOffering("offering-key", offering);

  // then
  const base = `/api/v1/issuance-applications/${applicationId}`;
  assert.deepEqual(requests, [
    {
      path: `${base}/contract-documents`,
      key: "pdf-key",
      body: "%PDF-example",
    },
    {
      path: `${base}/contracts`,
      key: "proposal-key",
      body: { contractDocumentId, termsVersion: 0 },
    },
    { path: `${base}/contracts/${contractId}/pdf`, key: null, body: undefined },
    { path: "/api/v1/offerings", key: "offering-key", body: offering },
  ]);
  assert.equal(await downloaded.text(), "%PDF-example");
  assert.equal(created.offeringId, offeringId);
});
