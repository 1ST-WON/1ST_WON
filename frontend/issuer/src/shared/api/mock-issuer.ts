import { MOCK_COMPANY_ID as COMPANY_ID } from "../config/env";
// 증권사 처리 단계를 흉내 내는 mock 서버. 실제 서버가 아니라 화면 시연용이며 응답은 openapi 명세 모양을 따른다.
const UNIT_PRICE = "10000";
const TARGET_QUANTITY = "10000";
const TARGET_AMOUNT = "100000000";
const ISSUE_FEE = "1000000";
const PLANNED_AMOUNT = "99000000";
const PROFIT_SHARE = "40000000";
const OWN_CONTRIBUTION = "0";
const DAY_MS = 86_400_000;

type MockDocument = {
  documentId: string;
  documentType: string;
  fileName: string;
  size: number;
  version: number;
  uploadedAt: string;
};

type MockReport = { reportId: string; submittedAt: string };

type MockProject = {
  projectId: string;
  companyId: string;
  name: string;
  summary: string;
  fundingPurpose: string;
  businessCost: string;
  step: number;
  documents: MockDocument[];
  reports: MockReport[];
  reviewId: string;
  reviewOutcome: "APPROVED" | "SUPPLEMENT_REQUIRED" | "REJECTED";
  contractRejected: boolean;
  idemKeys: Map<string, Response>;
  createdAt: string;
};

export type SimStep = {
  index: number;
  total: number;
  label: string;
  hint?: string;
  ready: boolean;
  done: boolean;
  projectName?: string;
};

// 한 단계씩 증권사가 처리하는 순서. user가 true인 단계는 발행인이 먼저 행동해야 다음으로 넘어간다.
const FLOW: { label: string; user?: string }[] = [
  {
    label: "심사 신청 대기",
    user: "개요·서류 탭에서 서류를 첨부하고 심사를 신청해 주세요.",
  },
  { label: "사업 심사 승인" },
  { label: "발행 신청 대기", user: "심사 탭에서 발행 신청을 해 주세요." },
  { label: "발행 신청 승인 · 투자계약안 제시" },
  {
    label: "계약 동의 대기",
    user: "발행 신청·계약 탭에서 계약에 동의해 주세요.",
  },
  { label: "계약 체결 · 증권 생성" },
  { label: "공모 시작" },
  { label: "청약 마감 · 배정" },
  { label: "납입 확정" },
  { label: "증권 발행 · 조달금 지급" },
  { label: "실적 제출 회차 등록" },
  { label: "실적 제출 대기", user: "실적 제출 화면에서 실적을 제출해 주세요." },
  { label: "실적 확정 · 분배 확정" },
  {
    label: "분배 지급 요청 대기",
    user: "지급 결과 화면에서 지급을 요청해 주세요.",
  },
  { label: "분배 지급 완료" },
  { label: "사업 종료 절차 시작" },
  { label: "권리 소멸 · 최종 대사 · 종료" },
];
const LAST_STEP = FLOW.length;
const STEP = {
  reviewSubmitted: 1,
  approved: 2,
  applicationSubmitted: 3,
  contractProposed: 4,
  contractConsented: 5,
  securityCreated: 6,
  offeringOpen: 7,
  allocated: 8,
  paymentConfirmed: 9,
  issued: 10,
  roundOpen: 11,
  reportSubmitted: 12,
  distributionConfirmed: 13,
  paying: 14,
  paid: 15,
  closing: 16,
  completed: LAST_STEP,
};

type CompanyItem =
  import("./schema").components["schemas"]["CompanyListResponse"]["items"][number];
type MockCompany = CompanyItem & {
  updatedAt: string;
  reason: string | null;
  versions: Map<string, number>;
  documents: {
    documentId: string;
    documentType: string;
    version: number;
    uploadedAt: string;
  }[];
};
function accountState(demo: boolean) {
  const companies: MockCompany[] = demo
    ? [
        {
          companyId: COMPANY_ID,
          name: "(주)와튼온",
          status: "APPROVED",
          updatedAt: new Date().toISOString(),
          reason: null,
          versions: new Map(),
          documents: [],
        },
      ]
    : [];
  return {
    companies,
    projects: [] as MockProject[],
    keys: new Map<string, Response>(),
    demo,
  };
}
const accounts = new Map<string, ReturnType<typeof accountState>>();
let account = accountState(true);
let projects = account.projects;
export function selectMockAccount(loginId: string) {
  account = accounts.get(loginId) ?? accountState(loginId === "ceo01");
  accounts.set(loginId, account);
  projects = account.projects;
  focusedId = null;
}
// Broker의 승인·반려 결과나 소속 해제를 흉내 낸다. 테스트와 시연에서 지금 로그인한 mock 계정에 적용한다.
export function decideMockCompany(
  companyId: string,
  status: "APPROVED" | "REJECTED",
  reason: string | null = null,
) {
  const company = account.companies.find((c) => c.companyId === companyId);
  if (!company) throw new Error("mock 기업이 없습니다.");
  company.status = status;
  company.reason = status === "REJECTED" ? reason : null;
  company.updatedAt = new Date().toISOString();
}

// 소속에서 빠진 상태를 만든다. 돌려받은 함수를 부르면 다시 소속된다.
export function leaveMockCompany(companyId: string) {
  const left = account.companies.find((c) => c.companyId === companyId);
  const from = account;
  from.companies = from.companies.filter((c) => c.companyId !== companyId);
  return () => {
    if (left) from.companies.push(left);
  };
}

function pageOf<T>(items: T[], url: URL) {
  const page = Number(url.searchParams.get("page") ?? 0);
  const size = Number(url.searchParams.get("size") ?? 20);
  return {
    items: items.slice(page * size, (page + 1) * size),
    page,
    size,
    totalCount: items.length,
  };
}
const newId = () => crypto.randomUUID();
const seedProject = () => {
  if (projects.length || !account.demo) return;
  projects.push(
    makeProject(
      "WattON Biz 1.0",
      "AI 전력 사용 패턴 분석 기술을 보유한 WattON의 소상공인용 전력관리기기 생산·판매 사업입니다.",
      "외주 생산 및 초도 양산 비용",
      "400000000",
    ),
  );
};

function makeProject(
  name: string,
  summary: string,
  fundingPurpose: string,
  businessCost: string,
): MockProject {
  return {
    projectId: newId(),
    companyId: COMPANY_ID,
    name,
    summary,
    fundingPurpose,
    businessCost,
    step: 0,
    documents: [],
    reports: [],
    reviewId: newId(),
    reviewOutcome: "APPROVED",
    contractRejected: false,
    idemKeys: new Map(),
    createdAt: new Date().toISOString(),
  };
}

const iso = (offsetDays: number) =>
  new Date(Date.now() + offsetDays * DAY_MS).toISOString();
const json = (body: unknown, status = 200) => Response.json(body, { status });
const problem = (status: number, code: string, detail: string) =>
  Response.json(
    { type: "about:blank", title: code, status, code, detail },
    { status, headers: { "Content-Type": "application/problem+json" } },
  );

function statusOf(p: MockProject) {
  if (p.step >= STEP.completed) return "COMPLETED";
  if (p.step >= STEP.issued) return "IN_PROGRESS";
  if (p.step >= STEP.approved) return "APPROVED";
  if (p.step >= STEP.reviewSubmitted)
    return p.reviewOutcome === "APPROVED" ? "SUBMITTED" : p.reviewOutcome;
  return "DRAFT";
}

const securityId = (p: MockProject) =>
  p.step >= STEP.securityCreated
    ? `${p.projectId.slice(0, 24)}000000000a01`
    : null;
const offeringId = (p: MockProject) =>
  p.step >= STEP.securityCreated
    ? `${p.projectId.slice(0, 24)}000000000b01`
    : null;

const applicationIdOf = (p: MockProject) =>
  p.step >= STEP.applicationSubmitted
    ? `${p.projectId.slice(0, 24)}000000000c01`
    : null;
const contractIdOf = (p: MockProject) =>
  `${p.projectId.slice(0, 24)}000000000d01`;
const MOCK_CONTRACT_VERSION = 0;
const MOCK_TERMS = [
  "WattON Biz 1.0 투자계약 조건 (시연용)",
  "- 발행 좌수 10,000좌, 좌당 10,000원",
  "- 투자자 전체 이익배분율: 계약상 분배 재원의 40%",
  "- 사업기간 18개월, 원금과 수익은 보장되지 않음",
].join("\n");

const summary = (p: MockProject) => ({
  projectId: p.projectId,
  name: p.name,
  status: statusOf(p),
  offeringId: offeringId(p),
  securityId: securityId(p),
});

function offeringStatus(p: MockProject) {
  if (p.step >= STEP.issued) return "COMPLETED";
  if (p.step >= STEP.paymentConfirmed) return "PAYMENT_CONFIRMED";
  if (p.step >= STEP.allocated) return "ALLOCATED";
  if (p.step >= STEP.offeringOpen) return "OPEN";
  return "PUBLISHED";
}

function distributionStatus(p: MockProject) {
  return p.step >= STEP.paid ? "COMPLETED" : "CONFIRMED";
}

function closeoutStatus(p: MockProject) {
  if (p.step >= STEP.completed) return "COMPLETED";
  if (p.step >= STEP.closing) return "REDEEMING";
  return "PENDING";
}

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const reportStatusOf = (p: MockProject) =>
  p.step >= STEP.distributionConfirmed
    ? "APPROVED"
    : p.step >= STEP.reportSubmitted
      ? "UNDER_REVIEW"
      : "SUBMITTED";
const MOCK_ROUND_VERSION = 1;
const roundIdOf = (p: MockProject) => `round-${p.projectId}`;
const payoutIdOf = (p: MockProject) => `payout-${p.projectId}`;

function find(id: string) {
  seedProject();
  return projects.find((p) => p.projectId === id);
}

function findBySecurity(id: string) {
  seedProject();
  return projects.find((p) => securityId(p) === id);
}

// 시뮬레이터와 정수 ID 경로는 사용자가 마지막으로 연 사업을 대상으로 한다.
let focusedId: string | null = null;
function activeProject() {
  seedProject();
  return (
    projects.find((p) => p.projectId === focusedId) ??
    projects.find((p) => p.step < LAST_STEP) ??
    projects.at(-1)
  );
}

export function simStatus(): SimStep | null {
  const p = activeProject();
  if (!p) return null;
  const done = p.step >= LAST_STEP;
  const current = FLOW[p.step];
  return {
    index: p.step,
    total: LAST_STEP,
    label: done ? "모든 단계가 끝났습니다" : (current?.label ?? ""),
    hint: current?.user,
    ready: !done && !current?.user,
    done,
    projectName: p.name,
  };
}

export function simAdvance() {
  const p = activeProject();
  if (!p || p.step >= LAST_STEP || FLOW[p.step]?.user) return false;
  p.step += 1;
  return true;
}

export function simResolveReview(outcome: MockProject["reviewOutcome"]) {
  const p = activeProject();
  if (!p || p.step !== STEP.reviewSubmitted) return false;
  p.reviewOutcome = outcome;
  if (outcome === "APPROVED") p.step = STEP.approved;
  return true;
}

export function simReset() {
  projects.length = 0;
  seedProject();
}

function userAdvance(p: MockProject, from: number) {
  if (p.step === from) p.step = from + 1;
}

async function readBody(request: Request) {
  try {
    return await request.json();
  } catch {
    return {};
  }
}

function idempotent(
  p: MockProject | undefined,
  request: Request,
  produce: () => Response,
) {
  const key = request.headers.get("Idempotency-Key");
  if (!key)
    return problem(400, "COMMON-001", "Idempotency-Key 헤더가 필요합니다.");
  const store = p?.idemKeys ?? account.keys;
  const cached = store.get(key);
  if (cached) return cached.clone();
  const response = produce();
  if (response.ok) store.set(key, response.clone());
  return response;
}

const REVIEW_REASON: Record<string, string> = {
  SUPPLEMENT_REQUIRED:
    "사업계획서의 자금 사용 내역을 구체적으로 보완해 주세요.",
  REJECTED: "제출한 서류만으로는 사업성을 확인하기 어렵습니다.",
};

function handleGet(path: string, url: URL): Response | undefined {
  let m: RegExpMatchArray | null;
  if ((m = path.match(/^\/projects\/([\w-]+)\/performance-reports$/))) {
    const p = find(m[1]);
    if (!p)
      return problem(404, "COMMON-004", "요청한 정보를 찾을 수 없습니다.");
    const items = [...p.reports].reverse().map((report) => ({
      reportId: report.reportId,
      reviewStatus: reportStatusOf(p),
      reason: null,
    }));
    return json({ items, page: 0, size: 20, totalCount: items.length });
  }
  if (path === "/companies")
    return json(
      pageOf(
        account.companies.map(({ companyId, name, status }) => ({
          companyId,
          name,
          status,
        })),
        url,
      ),
    );
  if ((m = path.match(/^\/companies\/([\w-]+)\/documents$/))) {
    const c = account.companies.find((c) => c.companyId === m![1]);
    return c
      ? json({ items: [...c.documents].reverse() })
      : problem(404, "COMMON-004", "기업을 찾을 수 없습니다.");
  }
  if ((m = path.match(/^\/companies\/([\w-]+)\/registration$/))) {
    const c = account.companies.find((c) => c.companyId === m![1]);
    return c
      ? json({
          companyId: c.companyId,
          status: c.status,
          reason: c.reason,
          updatedAt: c.updatedAt,
        })
      : problem(404, "COMMON-004", "기업을 찾을 수 없습니다.");
  }
  if (path === "/projects") {
    seedProject();
    const companyId = url.searchParams.get("companyId");
    if (companyId && !account.companies.some((c) => c.companyId === companyId))
      return problem(404, "COMMON-004", "요청한 리소스를 찾을 수 없습니다.");
    const status = url.searchParams.get("status");
    return json(
      pageOf(
        projects
          .filter(
            (p) =>
              (!companyId || p.companyId === companyId) &&
              (!status || statusOf(p) === status),
          )
          .map(summary)
          .reverse(),
        url,
      ),
    );
  }
  if ((m = path.match(/^\/projects\/([\w-]+)$/))) {
    const p = find(m[1]);
    if (!p)
      return problem(404, "COMMON-004", "요청한 정보를 찾을 수 없습니다.");
    return json({
      ...summary(p),
      companyId: p.companyId,
      summary: p.summary,
      fundingPurpose: p.fundingPurpose,
      businessCost: p.businessCost,
      issuanceApplicationId: applicationIdOf(p),
    });
  }
  if ((m = path.match(/^\/projects\/([\w-]+)\/documents$/))) {
    const p = find(m[1]);
    if (!p)
      return problem(404, "COMMON-004", "요청한 정보를 찾을 수 없습니다.");
    return json({
      items: [...p.documents]
        .reverse()
        .map(({ documentId, documentType, version, uploadedAt }) => ({
          documentId,
          documentType,
          version,
          uploadedAt,
        })),
    });
  }
  if ((m = path.match(/^\/projects\/([\w-]+)\/contracts$/))) {
    const p = find(m[1]);
    const proposed = p && p.step >= STEP.contractProposed;
    if (!p || (!proposed && !p.contractRejected))
      return problem(404, "COMMON-004", "요청한 정보를 찾을 수 없습니다.");
    const accepted = p.step >= STEP.contractConsented;
    return json({
      contractId: contractIdOf(p),
      version: MOCK_CONTRACT_VERSION,
      terms: MOCK_TERMS,
      status: accepted ? "ACCEPTED" : proposed ? "PROPOSED" : "REJECTED",
      acceptedAt: accepted ? iso(0) : null,
    });
  }
  if ((m = path.match(/^\/projects\/([\w-]+)\/reviews$/))) {
    const p = find(m[1]);
    if (!p)
      return problem(404, "COMMON-004", "요청한 정보를 찾을 수 없습니다.");
    if (p.step < STEP.reviewSubmitted)
      return json({ items: [], page: 0, size: 20, totalCount: 0 });
    const decided = p.step >= STEP.approved || p.reviewOutcome !== "APPROVED";
    return json({
      items: [
        {
          reviewId: p.reviewId,
          status: decided ? p.reviewOutcome : "RECEIVED",
          reason: decided ? (REVIEW_REASON[p.reviewOutcome] ?? null) : null,
          decidedAt: decided ? iso(0) : null,
        },
      ],
      page: 0,
      size: 20,
      totalCount: 1,
    });
  }
  if ((m = path.match(/^\/projects\/([\w-]+)\/valuations$/))) {
    const p = find(m[1]);
    if (!p || p.step < STEP.approved)
      return json({ items: [], page: 0, size: 20, totalCount: 0 });
    return json({
      items: [
        {
          valuationId: newId(),
          estimatedValue: "120000000",
          status: "APPROVED",
          summary:
            "전력 사용 패턴 분석 기술의 성장성과 시제품 검증 결과를 반영한 모의 평가입니다.",
        },
      ],
      page: 0,
      size: 20,
      totalCount: 1,
    });
  }
  if ((m = path.match(/^\/issuer\/projects\/([\w-]+)\/offering$/))) {
    const p = find(m[1]);
    if (!p || p.step < STEP.securityCreated)
      return problem(404, "COMMON-004", "아직 공모가 시작되지 않았습니다.");
    return json({
      offeringId: 1,
      terms: {
        unitPrice: UNIT_PRICE,
        targetQuantity: TARGET_QUANTITY,
        minSuccessRate: "1",
        profitShareRate: "0.4",
      },
      offeringStatus: offeringStatus(p),
      openAt: iso(-7),
      closeAt: iso(7),
    });
  }
  if ((m = path.match(/^\/offerings\/([\w-]+)$/))) {
    const p = projects.find((x) => offeringId(x) === m![1]);
    if (!p)
      return problem(404, "COMMON-004", "요청한 정보를 찾을 수 없습니다.");
    const subscribed = p.step >= STEP.offeringOpen ? TARGET_QUANTITY : "0";
    return json({
      offeringId: m[1],
      status: offeringStatus(p),
      unitPrice: UNIT_PRICE,
      targetQuantity: TARGET_QUANTITY,
      opensAt: iso(-7),
      closesAt: iso(7),
      subscribedQuantity: subscribed,
      enrollmentCount: p.step >= STEP.offeringOpen ? 4 : 0,
    });
  }
  if ((m = path.match(/^\/offerings\/([\w-]+)\/subscription-trends$/))) {
    const p = projects.find((x) => offeringId(x) === m![1]);
    if (!p)
      return problem(404, "COMMON-004", "요청한 정보를 찾을 수 없습니다.");
    if (p.step < STEP.offeringOpen) return json({ items: [] });
    const days = ["2500", "6000", TARGET_QUANTITY];
    return json({
      items: days.map((quantity, index) => ({
        bucketAt: iso(index - 7),
        cumulativeQuantity: quantity,
        cumulativeAmount: (BigInt(quantity) * BigInt(UNIT_PRICE)).toString(),
      })),
    });
  }
  if ((m = path.match(/^\/issuer\/offerings\/(\d+)\/allocation-summary$/))) {
    const p = activeProject();
    if (!p || p.step < STEP.allocated)
      return problem(404, "COMMON-004", "아직 배정 결과가 없습니다.");
    return json({
      decision: "ESTABLISHED",
      validQuantity: TARGET_QUANTITY,
      allocatedQuantity: TARGET_QUANTITY,
      allocatedAmount: TARGET_AMOUNT,
    });
  }
  if ((m = path.match(/^\/issuer\/projects\/([\w-]+)\/issuance$/))) {
    const p = find(m[1]);
    if (!p || p.step < STEP.paymentConfirmed)
      return problem(404, "COMMON-004", "아직 발행 결과가 없습니다.");
    const issued = p.step >= STEP.issued;
    return json({
      manifestQuantity: TARGET_QUANTITY,
      registrationStatus: issued ? "REGISTERED" : "PENDING",
      bookStatus: issued ? "RECORDED" : "PENDING",
      reconciliationStatus: issued ? "MATCHED" : "PENDING",
      issuanceStatus: issued ? "COMPLETED" : "PROCESSING",
    });
  }
  if ((m = path.match(/^\/issuer\/projects\/([\w-]+)\/funding-payout$/))) {
    const p = find(m[1]);
    if (!p || p.step < STEP.paymentConfirmed)
      return problem(404, "COMMON-004", "아직 조달금 정산 내역이 없습니다.");
    const paid = p.step >= STEP.issued;
    return json({
      raisedAmount: TARGET_AMOUNT,
      issueFee: ISSUE_FEE,
      plannedAmount: PLANNED_AMOUNT,
      paidAmount: paid ? PLANNED_AMOUNT : "0",
      paidAt: paid ? iso(0) : null,
      status: paid ? "PAID" : "PENDING",
      ownContribution: OWN_CONTRIBUTION,
    });
  }
  if ((m = path.match(/^\/issuer\/securities\/([\w-]+)\/summary$/))) {
    const p = findBySecurity(m[1]);
    if (!p || p.step < STEP.issued)
      return problem(404, "COMMON-004", "아직 발행된 증권이 없습니다.");
    const closed = p.step >= STEP.completed;
    return json({
      issuedQuantity: TARGET_QUANTITY,
      activeQuantity: closed ? "0" : TARGET_QUANTITY,
      burnedQuantity: closed ? TARGET_QUANTITY : "0",
      holderCount: closed ? 0 : 4,
      holdingDistribution: {},
      tradeCount: 23,
      tradeQuantity: "1240",
      tradeAmount: "12150000",
      confirmedTransferCount: 23,
      lifecycleStatus: closed
        ? "EXTINGUISHED"
        : p.step >= STEP.closing
          ? "CLOSING"
          : "ISSUED",
      reconciliationStatus: "MATCHED",
      institutionScope: {},
    });
  }
  if ((m = path.match(/^\/securities\/([\w-]+)\/trading-summary$/))) {
    const p = findBySecurity(m[1]);
    if (!p || p.step < STEP.issued)
      return problem(404, "COMMON-004", "아직 거래 내역이 없습니다.");
    return json({
      tradeCount: 23,
      tradedQuantity: "1240",
      confirmedQuantity: "1240",
    });
  }
  if ((m = path.match(/^\/issuer\/securities\/([\w-]+)\/rights-events$/))) {
    const p = findBySecurity(m[1]);
    if (!p || p.step < STEP.issued)
      return json({ items: [], page: 0, size: 20, totalCount: 0 });
    return json({
      items: [
        { type: "ISSUE", quantity: TARGET_QUANTITY, confirmedAt: iso(-30) },
        { type: "TRANSFER", quantity: "1240", confirmedAt: iso(-3) },
      ],
      page: 0,
      size: 20,
      totalCount: 2,
    });
  }
  if ((m = path.match(/^\/issuer\/securities\/([\w-]+)\/reporting-rounds$/))) {
    const p = findBySecurity(m[1]);
    if (!p || p.step < STEP.roundOpen) return json({ items: [] });
    const status =
      p.step >= STEP.distributionConfirmed
        ? "CONFIRMED"
        : p.step >= STEP.reportSubmitted
          ? "REPORT_SUBMITTED"
          : "OPEN";
    return json({
      items: [
        {
          roundId: 1,
          roundNo: 1,
          periodStart: iso(-180),
          periodEnd: iso(-1),
          status,
        },
      ],
    });
  }
  if ((m = path.match(/^\/securities\/([\w-]+)\/distributions$/))) {
    const p = findBySecurity(m[1]);
    if (!p || p.step < STEP.distributionConfirmed)
      return json({ items: [], page: 0, size: 20, totalCount: 0 });
    const status = distributionStatus(p);
    return json({
      items: [
        {
          roundId: roundIdOf(p),
          status,
          recordAt: iso(-1),
          totalPayableAmount: PROFIT_SHARE,
          paidAmount: status === "COMPLETED" ? PROFIT_SHARE : "0",
          payoutRequestId: p.step >= STEP.paying ? payoutIdOf(p) : null,
          version: MOCK_ROUND_VERSION,
        },
      ],
      page: 0,
      size: 20,
      totalCount: 1,
    });
  }
  if ((m = path.match(/^\/issuer\/securities\/([\w-]+)\/closure$/))) {
    const p = findBySecurity(m[1]);
    if (!p)
      return problem(404, "COMMON-004", "요청한 정보를 찾을 수 없습니다.");
    const done = p.step >= STEP.completed;
    return json({
      closureStatus: closeoutStatus(p),
      extinguishedQuantity: done ? TARGET_QUANTITY : "0",
      remainingQuantity: done ? "0" : TARGET_QUANTITY,
      reconciliationStatus: done ? "APPLIED" : "PENDING",
      closedAt: done ? iso(0) : undefined,
    });
  }
  if ((m = path.match(/^\/securities\/([\w-]+)\/closeout$/))) {
    const p = findBySecurity(m[1]);
    if (!p || p.step < STEP.closing)
      return problem(404, "COMMON-004", "종료 절차가 시작되지 않았습니다.");
    const done = p.step >= STEP.completed;
    return json({
      status: closeoutStatus(p),
      outstandingQuantity: done ? "0" : TARGET_QUANTITY,
      extinguishedQuantity: done ? TARGET_QUANTITY : "0",
      reconciledAt: done ? iso(0) : null,
    });
  }
  if ((m = path.match(/^\/securities\/([\w-]+)\/funding-settlements$/))) {
    const p = findBySecurity(m[1]);
    if (!p || p.step < STEP.paymentConfirmed)
      return problem(404, "COMMON-004", "요청한 정보를 찾을 수 없습니다.");
    const paid = p.step >= STEP.issued;
    return json({
      raisedAmount: TARGET_AMOUNT,
      feeAmount: ISSUE_FEE,
      payableAmount: PLANNED_AMOUNT,
      paidAmount: paid ? PLANNED_AMOUNT : "0",
      status: paid ? "PAID" : "PENDING",
    });
  }
  if ((m = path.match(/^\/offerings\/([\w-]+)\/allocation-results$/))) {
    const p = projects.find((x) => offeringId(x) === m![1]);
    if (!p || p.step < STEP.allocated)
      return problem(404, "COMMON-004", "아직 배정 결과가 없습니다.");
    return json({
      status: offeringStatus(p),
      allocatedTotal: TARGET_QUANTITY,
      validPaidQuantity: TARGET_QUANTITY,
      failureReason: null,
    });
  }
  if ((m = path.match(/^\/securities\/([\w-]+)\/issuance-results$/))) {
    const p = findBySecurity(m[1]);
    if (!p || p.step < STEP.paymentConfirmed)
      return problem(404, "COMMON-004", "아직 발행 결과가 없습니다.");
    const issued = p.step >= STEP.issued;
    return json({
      issuanceStatus: issued ? "COMPLETED" : "IN_PROGRESS",
      issuedQuantity: issued ? TARGET_QUANTITY : "0",
      reconciledAt: issued ? iso(0) : null,
    });
  }
  if ((m = path.match(/^\/securities\/([\w-]+)\/overview$/))) {
    const p = findBySecurity(m[1]);
    if (!p || p.step < STEP.issued)
      return problem(404, "COMMON-004", "아직 발행된 증권이 없습니다.");
    const closed = p.step >= STEP.completed;
    return json({
      securityId: m[1],
      lifecycleStatus: closed
        ? "EXTINGUISHED"
        : p.step >= STEP.closing
          ? "CLOSING"
          : "ISSUED",
      outstandingQuantity: closed ? "0" : TARGET_QUANTITY,
      holderCount: closed ? 0 : 4,
      confirmedAt: iso(-30),
    });
  }
  if ((m = path.match(/^\/securities\/([\w-]+)\/rights-events$/))) {
    const p = findBySecurity(m[1]);
    if (!p || p.step < STEP.issued)
      return json({ items: [], page: 0, size: 20, totalCount: 0 });
    return json({
      items: [
        {
          eventType: "ISSUE",
          aggregateQuantity: TARGET_QUANTITY,
          recordedAt: iso(-30),
        },
        {
          eventType: "TRANSFER",
          aggregateQuantity: "1240",
          recordedAt: iso(-3),
        },
      ],
      page: 0,
      size: 20,
      totalCount: 2,
    });
  }
  if (path === "/issuer/forms")
    return json({ formVersionId: 1, downloadUrl: "#" });
  void url;
  return undefined;
}

async function handlePost(
  path: string,
  request: Request,
): Promise<Response | undefined> {
  seedProject();
  let m: RegExpMatchArray | null;
  if (path === "/companies") {
    const body = await readBody(request);
    if (
      !body.representativeName?.trim() ||
      !body.managerName?.trim() ||
      !/^[0-9-]{9,13}$/.test(body.managerPhone ?? "")
    )
      return problem(400, "COMMON-001", "입력값을 확인하세요.");
    return idempotent(undefined, request, () => {
      const company: MockCompany = {
        companyId: newId(),
        name: body.name,
        status: "PENDING",
        updatedAt: new Date().toISOString(),
        reason: null,
        versions: new Map(),
        documents: [],
      };
      account.companies.push(company);
      return json(
        { companyId: company.companyId, status: company.status },
        201,
      );
    });
  }
  if (
    (m = path.match(
      /^\/companies\/([\w-]+)\/(documents|registration-requests)$/,
    ))
  ) {
    const c = account.companies.find((c) => c.companyId === m![1]);
    if (!c) return problem(404, "COMMON-004", "기업을 찾을 수 없습니다.");
    if (m[2] === "documents") {
      const form = await request.formData();
      const documentType = String(form.get("documentType"));
      return idempotent(undefined, request, () => {
        const version = (c.versions.get(documentType) ?? -1) + 1;
        c.versions.set(documentType, version);
        const doc = {
          documentId: newId(),
          documentType,
          version,
          uploadedAt: new Date().toISOString(),
        };
        c.documents.push(doc);
        return json(doc, 201);
      });
    }
    return idempotent(undefined, request, () => {
      if (c.status !== "REJECTED")
        return problem(
          422,
          "COMMON-007",
          "반려된 기업만 재신청할 수 있습니다.",
        );
      c.status = "PENDING";
      c.reason = null;
      c.updatedAt = new Date().toISOString();
      return json(
        { companyId: c.companyId, status: c.status, updatedAt: c.updatedAt },
        202,
      );
    });
  }
  if (path === "/projects") {
    const body = await readBody(request);
    return idempotent(undefined, request, () => {
      const p = makeProject(
        body.name,
        body.summary,
        body.fundingPurpose,
        body.businessCost,
      );
      if (
        !account.companies.some(
          (c) => c.companyId === body.companyId && c.status === "APPROVED",
        )
      )
        return problem(
          422,
          "COMMON-007",
          "승인된 기업만 사업을 등록할 수 있습니다.",
        );
      p.companyId = body.companyId;
      projects.push(p);
      focusedId = p.projectId;
      return json({ projectId: p.projectId, status: "DRAFT" }, 201);
    });
  }
  if ((m = path.match(/^\/projects\/([\w-]+)\/documents$/))) {
    const p = find(m[1]);
    if (!p)
      return problem(404, "COMMON-004", "요청한 정보를 찾을 수 없습니다.");
    const form = await request.formData();
    const file = form.get("file");
    const type = String(form.get("documentType") ?? "OTHER");
    return idempotent(p, request, () => {
      const doc: MockDocument = {
        documentId: newId(),
        documentType: type,
        fileName: file instanceof File ? file.name : "document",
        size: file instanceof File ? file.size : 0,
        version: p.documents.filter((d) => d.documentType === type).length,
        uploadedAt: new Date().toISOString(),
      };
      p.documents.push(doc);
      return json(
        {
          documentId: doc.documentId,
          documentType: doc.documentType,
          version: doc.version,
          uploadedAt: doc.uploadedAt,
        },
        201,
      );
    });
  }
  if ((m = path.match(/^\/projects\/([\w-]+)\/review-requests$/))) {
    const p = find(m[1]);
    if (!p)
      return problem(404, "COMMON-004", "요청한 정보를 찾을 수 없습니다.");
    return idempotent(p, request, () => {
      p.reviewId = newId();
      p.reviewOutcome = "APPROVED";
      p.step = STEP.reviewSubmitted;
      return json({ reviewId: p.reviewId, status: "SUBMITTED" }, 202);
    });
  }
  if ((m = path.match(/^\/projects\/([\w-]+)\/review-supplements$/))) {
    const p = find(m[1]);
    if (!p)
      return problem(404, "COMMON-004", "요청한 정보를 찾을 수 없습니다.");
    return idempotent(p, request, () => {
      p.reviewOutcome = "APPROVED";
      p.step = STEP.reviewSubmitted;
      return json({ reviewId: p.reviewId, status: "SUBMITTED" }, 202);
    });
  }
  if ((m = path.match(/^\/projects\/([\w-]+)\/issuance-applications$/))) {
    const p = find(m[1]);
    if (!p)
      return problem(404, "COMMON-004", "요청한 정보를 찾을 수 없습니다.");
    const body = await readBody(request);
    return idempotent(p, request, () => {
      if (
        !/^[1-9][0-9]{0,77}$/.test(String(body.desiredQuantity)) ||
        !/^[1-9][0-9]{0,18}$/.test(String(body.desiredUnitPrice)) ||
        typeof body.reviewId !== "string"
      )
        return problem(400, "COMMON-001", "요청 형식이 올바르지 않습니다.");
      if (p.step !== STEP.approved || body.reviewId !== p.reviewId)
        return problem(
          422,
          "COMMON-007",
          "발행을 신청할 수 있는 상태가 아닙니다.",
        );
      p.contractRejected = false;
      userAdvance(p, STEP.approved);
      return json(
        { applicationId: applicationIdOf(p), status: "SUBMITTED" },
        201,
      );
    });
  }
  if ((m = path.match(/^\/contracts\/([\w-]+)\/(acceptances|rejections)$/))) {
    const [, contractId, action] = m;
    const p = projects.find((item) => contractIdOf(item) === contractId);
    if (!p)
      return problem(404, "COMMON-004", "요청한 정보를 찾을 수 없습니다.");
    const body = await readBody(request);
    return idempotent(p, request, () => {
      if (
        p.step !== STEP.contractProposed ||
        body.version !== MOCK_CONTRACT_VERSION
      )
        return problem(
          409,
          "COMMON-005",
          "계약 정보가 변경되었습니다. 최신 내용을 확인해 주세요.",
        );
      // 시연에서는 Broker 반영을 기다리지 않고 바로 반영한다.
      if (action === "acceptances") userAdvance(p, STEP.contractProposed);
      else {
        p.step = STEP.approved;
        p.contractRejected = true;
      }
      return json(
        {
          contractId,
          version: MOCK_CONTRACT_VERSION,
          ...(action === "acceptances"
            ? { terms: MOCK_TERMS, acceptedAt: null }
            : {}),
          status: "PROPOSED",
        },
        202,
      );
    });
  }
  if ((m = path.match(/^\/projects\/([\w-]+)\/performance-reports$/))) {
    const p = find(m[1]);
    if (!p)
      return problem(404, "COMMON-004", "요청한 정보를 찾을 수 없습니다.");
    const body = await readBody(request);
    return idempotent(p, request, () => {
      const { periodStart, periodEnd, summary, documentIds } = body;
      const text = typeof summary === "string" ? summary.trim() : "";
      const ids: unknown[] = Array.isArray(documentIds) ? documentIds : [];
      if (
        !DATE_ONLY.test(String(periodStart)) ||
        !DATE_ONLY.test(String(periodEnd)) ||
        periodEnd < periodStart ||
        !text ||
        text.length > 2000 ||
        !ids.length
      )
        return problem(400, "COMMON-001", "요청 형식이 올바르지 않습니다.");
      if (!securityId(p))
        return problem(
          422,
          "COMMON-007",
          "아직 증권 발행이 끝나지 않았습니다.",
        );
      if (!ids.every((id) => p.documents.some((d) => d.documentId === id)))
        return problem(
          422,
          "COMMON-007",
          "이 사업의 증빙이 아닌 문서가 있습니다.",
        );
      userAdvance(p, STEP.roundOpen);
      const report = {
        reportId: newId(),
        submittedAt: new Date().toISOString(),
      };
      p.reports.push(report);
      return json(
        { reportId: report.reportId, reviewStatus: "SUBMITTED", reason: null },
        202,
      );
    });
  }
  if ((m = path.match(/^\/distributions\/([\w-]+)\/payout-requests$/))) {
    const roundId = m[1];
    const p = projects.find((item) => roundIdOf(item) === roundId);
    if (!p)
      return problem(404, "COMMON-004", "요청한 정보를 찾을 수 없습니다.");
    const body = await readBody(request);
    return idempotent(p, request, () => {
      if (p.step >= STEP.paying)
        return problem(
          422,
          "COMMON-007",
          "이미 지급 요청이 접수된 회차입니다.",
        );
      if (body.expectedVersion !== MOCK_ROUND_VERSION)
        return problem(
          409,
          "COMMON-005",
          "회차 정보가 변경되었습니다. 최신 내용을 확인해 주세요.",
        );
      userAdvance(p, STEP.distributionConfirmed);
      return json(
        { payoutRequestId: payoutIdOf(p), roundId, status: "REQUESTED" },
        202,
      );
    });
  }
  if ((m = path.match(/^\/issuer\/offerings\/(\d+)\/shortfall-decisions$/))) {
    return idempotent(activeProject(), request, () =>
      json({ decisionId: 1, status: "RECORDED" }, 201),
    );
  }
  return undefined;
}

export async function mockIssuer(
  request: Request,
): Promise<Response | undefined> {
  const url = new URL(request.url);
  const path = url.pathname.replace(/^.*\/api\/v1/, "");
  if (request.method === "GET") return handleGet(path, url);
  if (request.method === "POST") return handlePost(path, request);
  return undefined;
}
