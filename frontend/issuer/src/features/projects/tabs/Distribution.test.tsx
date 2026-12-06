import "@/shared/test/dom";
import assert from "node:assert/strict";
import { test } from "node:test";
import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { signInIssuer } from "@/shared/api/browser-auth";
import { queryClient } from "@/shared/api/session";
import { fakeIssuerServer } from "@/shared/test/fakeIssuerServer";
import { PayoutTab } from "./Distribution";
import type { ProjectDetail } from "./types";

const WAIT = { timeout: 5000 };
const SECURITY_ID = "55555555-5555-4555-8555-555555555555";
const ROUND_A = "66666666-6666-4666-8666-666666666666";
const ROUND_B = "77777777-7777-4777-8777-777777777777";

const round = (roundId: string, recordAt: string) => ({
  roundId,
  status: "CONFIRMED",
  recordAt,
  totalPayableAmount: "40000000",
  paidAmount: "0",
  payoutRequestId: null,
  version: 1,
});

const page = (items: unknown[]) =>
  Response.json({ items, page: 0, size: 20, totalCount: items.length });

test("더 최신 회차가 맨 위에 와도 요청한 회차에 요청 ID가 보이기 전에는 재조회를 끝내지 않고 접수 표시도 붙이지 않는다", async (t) => {
  // given
  let listCalls = 0;
  let requested = false;
  fakeIssuerServer(t, {
    [`GET /securities/${SECURITY_ID}/distributions`]: () => {
      listCalls++;
      return requested
        ? page([
            round(ROUND_B, "2026-12-05T00:00:00Z"),
            round(ROUND_A, "2026-12-01T00:00:00Z"),
          ])
        : page([round(ROUND_A, "2026-12-01T00:00:00Z")]);
    },
    [`POST /distributions/${ROUND_A}/payout-requests`]: () => {
      requested = true;
      return Response.json(
        { payoutRequestId: "payout-a", roundId: ROUND_A, status: "REQUESTED" },
        { status: 202 },
      );
    },
  });
  await signInIssuer("usera", "test-password1");
  const detail: ProjectDetail = {
    projectId: "project-a",
    companyId: "company-a",
    name: "A 사업",
    summary: "요약",
    fundingPurpose: "목적",
    businessCost: "400000000",
    status: "IN_PROGRESS",
    offeringId: "offering-a",
    securityId: SECURITY_ID,
    issuanceApplicationId: null,
  };
  render(
    <QueryClientProvider client={queryClient}>
      <PayoutTab projectId="project-a" project={detail} />
    </QueryClientProvider>,
  );

  // when
  fireEvent.click(await screen.findByRole("checkbox", {}, WAIT));
  fireEvent.click(screen.getByRole("button", { name: "지급 요청" }));
  await new Promise((resolve) => setTimeout(resolve, 3_300));

  // then
  assert.ok(listCalls >= 4);
  assert.equal(screen.queryByText(/지급 요청을 접수했어요/), null);
  assert.equal(screen.queryByText(/접수됨/), null);
});
