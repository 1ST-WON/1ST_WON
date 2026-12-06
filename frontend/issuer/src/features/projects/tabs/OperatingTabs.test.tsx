import "@/shared/test/dom";
import assert from "node:assert/strict";
import { test } from "node:test";
import type { ReactNode } from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { signInIssuer } from "@/shared/api/browser-auth";
import { queryClient } from "@/shared/api/session";
import { fakeIssuerServer } from "@/shared/test/fakeIssuerServer";
import { DistributionTab, PayoutTab } from "./Distribution";
import OfferingTab from "./Offering";
import OverviewTab from "./Overview";
import { ClosureTab } from "./Securities";
import type { ProjectDetail } from "./types";

const WAIT = { timeout: 5000 };
const PROJECT_ID = "11111111-1111-4111-8111-111111111111";
const OFFERING_ID = "22222222-2222-4222-8222-222222222222";
const SECURITY_ID = "33333333-3333-4333-8333-333333333333";

const base: ProjectDetail = {
  projectId: PROJECT_ID,
  companyId: "company-a",
  name: "A 사업",
  summary: "요약",
  fundingPurpose: "목적",
  businessCost: "400000000",
  status: "APPROVED",
  offeringId: OFFERING_ID,
  securityId: SECURITY_ID,
  issuanceApplicationId: "application-a",
};

const page = (items: unknown[]) =>
  Response.json({ items, page: 0, size: 20, totalCount: items.length });

function show(children: ReactNode) {
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>{children}</MemoryRouter>
    </QueryClientProvider>,
  );
}

test("개요 탭은 서버에 저장된 서류 목록을 받은 순서(최신 순)대로 보여 준다", async (t) => {
  // given
  fakeIssuerServer(t, {
    [`GET /projects/${PROJECT_ID}/reviews`]: () => page([]),
    [`GET /projects/${PROJECT_ID}/documents`]: () =>
      Response.json({
        items: [
          {
            documentId: "doc-new",
            documentType: "BUSINESS_PLAN",
            version: 1,
            uploadedAt: "2026-12-02T00:00:00Z",
          },
          {
            documentId: "doc-old",
            documentType: "COST_ESTIMATE",
            version: 0,
            uploadedAt: "2026-12-01T00:00:00Z",
          },
        ],
      }),
  });
  await signInIssuer("usera", "test-password1");
  const draft = {
    ...base,
    status: "DRAFT" as const,
    offeringId: null,
    securityId: null,
    issuanceApplicationId: null,
  };

  // when
  show(<OverviewTab projectId={PROJECT_ID} project={draft} />);

  // then
  await screen.findByText("v1", {}, WAIT);
  const rows = screen.getAllByRole("row").slice(1);
  assert.deepEqual(
    rows.map((row) => within(row).getAllByRole("cell")[0].textContent),
    ["사업계획서", "비용 산출서"],
  );
  assert.equal(screen.queryByText("이번에 올린 파일"), null);
});

test("공모가 취소되면 전액 환불과 발행 안 됨을 안내한다", async (t) => {
  // given
  fakeIssuerServer(t, {
    [`GET /offerings/${OFFERING_ID}`]: () =>
      Response.json({
        offeringId: OFFERING_ID,
        status: "CANCELLED",
        unitPrice: "10000",
        targetQuantity: "10000",
        opensAt: "2026-11-01T00:00:00Z",
        closesAt: "2026-11-08T00:00:00Z",
        subscribedQuantity: "2500",
        enrollmentCount: 3,
      }),
    [`GET /offerings/${OFFERING_ID}/allocation-results`]: () =>
      Response.json({
        status: "CANCELLED",
        allocatedTotal: "0",
        validPaidQuantity: "0",
        failureReason: "SUBSCRIPTION_SHORTFALL",
      }),
    [`GET /offerings/${OFFERING_ID}/subscription-trends`]: () =>
      Response.json({ items: [] }),
  });
  await signInIssuer("usera", "test-password1");

  // when
  show(<OfferingTab projectId={PROJECT_ID} project={base} />);

  // then
  await screen.findByText("공모가 성립하지 않았어요.", {}, WAIT);
  assert.ok(screen.getByText(/전액 환불되고/));
  assert.ok(screen.getByText("25%"));
});

test("실적 제출과 지급 요청은 확인 체크박스를 고르기 전에는 잠겨 있다", async (t) => {
  // given
  fakeIssuerServer(t, {
    [`GET /securities/${SECURITY_ID}/distributions`]: () =>
      page([
        {
          roundId: "round-a",
          status: "CONFIRMED",
          recordAt: "2026-12-01T00:00:00Z",
          totalPayableAmount: "40000000",
          paidAmount: "0",
          payoutRequestId: null,
          version: 1,
        },
      ]),
    [`GET /projects/${PROJECT_ID}/performance-reports`]: () => page([]),
  });
  await signInIssuer("usera", "test-password1");
  show(
    <>
      <DistributionTab projectId={PROJECT_ID} project={base} />
      <PayoutTab projectId={PROJECT_ID} project={base} />
    </>,
  );
  const report = screen.getByRole("button", { name: "실적 제출" });
  const pay = await screen.findByRole("button", { name: "지급 요청" }, WAIT);
  const lockedBefore = [report, pay].map(
    (button) => (button as HTMLButtonElement).disabled,
  );

  // when
  screen
    .getAllByRole("checkbox", { name: /확인했어요|확보했어요/ })
    .forEach((box) => fireEvent.click(box));

  // then
  assert.deepEqual(lockedBefore, [true, true]);
  assert.deepEqual(
    [report, pay].map((button) => (button as HTMLButtonElement).disabled),
    [false, false],
  );
});

test("종료가 끝나면 네 단계를 모두 완료로 보여 주고 새 사업 준비 링크를 준다", async (t) => {
  // given
  fakeIssuerServer(t, {
    [`GET /securities/${SECURITY_ID}/closeout`]: () =>
      Response.json({
        status: "COMPLETED",
        outstandingQuantity: "0",
        extinguishedQuantity: "10000",
        reconciledAt: "2026-12-05T00:00:00Z",
      }),
    [`GET /securities/${SECURITY_ID}/overview`]: () =>
      Response.json({
        securityId: SECURITY_ID,
        lifecycleStatus: "EXTINGUISHED",
        outstandingQuantity: "0",
        holderCount: 0,
        confirmedAt: "2026-12-05T00:00:00Z",
      }),
    [`GET /securities/${SECURITY_ID}/distributions`]: () =>
      page([
        {
          roundId: "round-a",
          status: "COMPLETED",
          recordAt: "2026-12-01T00:00:00Z",
          totalPayableAmount: "40000000",
          paidAmount: "40000000",
          payoutRequestId: "payout-a",
          version: 2,
        },
      ]),
    [`GET /projects/${PROJECT_ID}/performance-reports`]: () =>
      page([{ reportId: "report-a", reviewStatus: "APPROVED", reason: null }]),
  });
  await signInIssuer("usera", "test-password1");

  // when
  show(<ClosureTab projectId={PROJECT_ID} project={base} />);

  // then
  await screen.findByText("사업이 종료되었어요", {}, WAIT);
  await screen.findByText("새로운 사업 준비하기", {}, WAIT);
  const steps = screen.getAllByRole("listitem");
  assert.deepEqual(
    steps.map((step) => step.classList.contains("done")),
    [true, true, true, true],
  );
});
