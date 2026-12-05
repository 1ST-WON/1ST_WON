// 발행·공모 조건 저장소(Mock). 실제 API 연동 시 이 파일의 조회·저장 함수를 API 호출로 바꾸고,
// 화면과 서버 액션은 이 파일의 함수 시그니처만 쓰도록 유지한다.
import {
  appendHistory,
  completeReviewForDemo,
  getApplication,
  listApprovedApplications,
} from "@/features/applications/store";
import type { Application } from "@/features/applications/types";
import { contractOf } from "@/features/contracts/store";
import { activeRequestOf } from "@/features/issuance-requests/store";
import {
  getProduct,
  isProductReady,
  saveJointVentureStructure,
  saveOfferingTerms,
  saveSubscriptionLimit,
} from "@/features/products/store";
import { kstDateKey } from "@/shared/lib/datetime";
import { formatWon } from "@/shared/lib/money";
import {
  POLICY,
  checksOf,
  defaultDraftFor,
  deriveOffer,
  isPositiveInteger,
  isRealDate,
  policySnapshot,
  type CheckInput,
  type ContractRef,
  type RequestRef,
} from "./rules";
import {
  MEMO_MAX,
  SECURITY_TYPE,
  TERM_STATUSES,
  type Condition,
  type ConditionRefs,
  type Confirmation,
  type TermCheck,
  type TermStatus,
  type TermsDraft,
  type TermsQuery,
} from "./types";

export class TermsRuleError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

const REVIEWER = "김우리";

// ── 시드 ───────────────────────────────────────────────────

interface Seed {
  appSeq: number;
  status: TermStatus;
  assignee: string;
  registeredAt: string;
  draft: Partial<TermsDraft>;
  termsVersion: number;
  /** [시각, 처리, 메모] */
  events: Array<[string, string, string?]>;
  /** 확정 완료 시드: 확정 당시의 연결 정보 */
  confirmed?: {
    at: string;
    requestId: string;
    contractId: string;
    contractVersion: number;
  };
}

// 번호(PRD-2026-0001~)는 이 순서대로 붙는다. 확정 완료 시드의 일시는 계약 체결 이후, 증권신고 제출 이전이다.
const SEEDS: Seed[] = [
  {
    appSeq: 1,
    status: "CONFIRMED",
    assignee: "이인초",
    registeredAt: "2026-11-10T08:00:00Z",
    termsVersion: 2,
    draft: {
      offerFrom: "2026-12-01",
      offerTo: "2026-12-08",
      allocationDate: "2026-12-10",
      paymentDate: "2026-12-11",
      memo: "승인 조달금액 기준으로 확정",
    },
    events: [
      ["2026-11-10T09:00:00Z", "임시 저장", "공모 조건 v2"],
      ["2026-11-11T02:00:00Z", "검토 요청", "공모 조건 v2"],
    ],
    confirmed: {
      at: "2026-11-12T03:00:00Z",
      requestId: "IS-2611-0007",
      contractId: "CTR-2026-0042",
      contractVersion: 1,
    },
  },
  {
    appSeq: 3,
    status: "CONFIRMED",
    assignee: "청소를",
    registeredAt: "2026-11-15T03:00:00Z",
    termsVersion: 2,
    draft: {
      offerFrom: "2026-12-03",
      offerTo: "2026-12-10",
      allocationDate: "2026-12-12",
      paymentDate: "2026-12-13",
    },
    events: [
      ["2026-11-15T05:00:00Z", "임시 저장", "공모 조건 v2"],
      ["2026-11-15T08:00:00Z", "검토 요청", "공모 조건 v2"],
    ],
    confirmed: {
      at: "2026-11-16T02:00:00Z",
      requestId: "IS-2611-0008",
      contractId: "CTR-2026-0043",
      contractVersion: 2,
    },
  },
  {
    appSeq: 14,
    status: "PENDING",
    assignee: "박재롬",
    registeredAt: "2026-11-26T05:00:00Z",
    termsVersion: 2,
    draft: {
      offerFrom: "2026-12-09",
      offerTo: "2026-12-16",
      allocationDate: "2026-12-18",
      paymentDate: "2026-12-19",
      memo: "계약 체결 후 청약 일정 확정",
    },
    events: [
      ["2026-11-27T01:00:00Z", "임시 저장", "공모 조건 v2"],
      ["2026-11-27T05:00:00Z", "검토 요청", "공모 조건 v2"],
    ],
  },
  {
    appSeq: 15,
    status: "REVIEWING",
    assignee: "최유리",
    registeredAt: "2026-11-22T01:00:00Z",
    termsVersion: 1,
    draft: {},
    events: [],
  },
  {
    appSeq: 16,
    status: "CONFIRMED",
    assignee: "김도록",
    registeredAt: "2026-11-16T06:00:00Z",
    termsVersion: 2,
    draft: {
      offerFrom: "2026-12-08",
      offerTo: "2026-12-15",
      allocationDate: "2026-12-17",
      paymentDate: "2026-12-18",
    },
    events: [
      ["2026-11-16T08:00:00Z", "임시 저장", "공모 조건 v2"],
      ["2026-11-17T05:00:00Z", "검토 요청", "공모 조건 v2"],
    ],
    confirmed: {
      at: "2026-11-18T02:00:00Z",
      requestId: "IS-2611-0010",
      contractId: "CTR-2026-0044",
      contractVersion: 1,
    },
  },
  {
    appSeq: 17,
    status: "REVIEWING",
    assignee: "이인초",
    registeredAt: "2026-11-24T01:00:00Z",
    termsVersion: 2,
    draft: {
      offerFrom: "2026-12-12",
      offerTo: "2026-12-19",
      allocationDate: "2026-12-21",
      paymentDate: "2026-12-22",
    },
    events: [["2026-11-25T03:00:00Z", "임시 저장", "공모 조건 v2"]],
  },
  {
    appSeq: 18,
    status: "CONFIRMED",
    assignee: "박재롬",
    registeredAt: "2026-11-18T03:00:00Z",
    termsVersion: 2,
    draft: {
      offerFrom: "2026-12-11",
      offerTo: "2026-12-18",
      allocationDate: "2026-12-20",
      paymentDate: "2026-12-21",
    },
    events: [
      ["2026-11-18T04:00:00Z", "임시 저장", "공모 조건 v2"],
      ["2026-11-18T06:00:00Z", "검토 요청", "공모 조건 v2"],
    ],
    confirmed: {
      at: "2026-11-18T08:00:00Z",
      requestId: "IS-2611-0014",
      contractId: "CTR-2026-0045",
      contractVersion: 1,
    },
  },
  {
    appSeq: 19,
    status: "REVIEWING",
    assignee: "청소를",
    registeredAt: "2026-11-25T01:00:00Z",
    termsVersion: 1,
    draft: { offerFrom: "2026-12-14" },
    events: [],
  },
  {
    appSeq: 20,
    status: "REVIEWING",
    assignee: "박재롬",
    registeredAt: "2026-11-29T05:00:00Z",
    termsVersion: 1,
    draft: {
      offerFrom: "2026-11-27",
      offerTo: "2026-12-03",
      allocationDate: "2026-12-05",
      paymentDate: "2026-12-06",
    },
    events: [["2026-11-29T07:00:00Z", "임시 저장", "공모 조건 v1"]],
  },
];

function productNo(seq: number) {
  return `PRD-2026-${String(seq).padStart(4, "0")}`;
}

/** 연결 식별정보(Mock). 실제 API 명세가 확정되면 필드명과 형식을 교체한다. */
function refsOf(
  application: Application,
  no: string,
  termsVersion: number,
  contract: ContractRef,
  requestId: string,
): ConditionRefs {
  return {
    companyKey: application.company.businessNumber,
    businessId: application.id,
    issuanceRequestId: requestId,
    contractId: contract.id,
    contractVersion: contract.version,
    productNo: no,
    offeringRoundId: `RND-${no.slice(-4)}-01`,
    termsVersion,
  };
}

function confirmationNote(refs: ConditionRefs): string {
  return `공모 조건 v${refs.termsVersion} · 체결 계약 ${refs.contractId} v${refs.contractVersion} · 발행 신청 ${refs.issuanceRequestId} · 공모 회차 ${refs.offeringRoundId}`;
}

function buildSeed(seed: Seed, seq: number): Condition | null {
  const application = getApplication(
    `APP-2611-${String(seed.appSeq).padStart(4, "0")}`,
  );
  if (!application) return null;
  const no = productNo(seq);
  const draft: TermsDraft = { ...defaultDraftFor(application), ...seed.draft };
  const condition: Condition = {
    applicationId: application.id,
    productNo: no,
    status: seed.status,
    assignee: seed.assignee,
    registeredAt: seed.registeredAt,
    termsVersion: seed.termsVersion,
    draft,
    policy: policySnapshot(),
    history: [
      {
        at: seed.registeredAt,
        actor: REVIEWER,
        action: "조건 작성",
        note: "사업 심사 승인 건 기준으로 발행·공모 조건 작성 시작 · 공모 조건 v1",
      },
      ...seed.events.map(([at, action, note]) => ({
        at,
        actor: seed.assignee,
        action,
        note,
      })),
    ],
  };
  if (seed.confirmed) {
    // 확정 당시의 계약 체결 상태를 그대로 기록한다. 이후 계약이 변경되어도 확정 결과는 바뀌지 않는다.
    const contract: ContractRef = {
      id: seed.confirmed.contractId,
      version: seed.confirmed.contractVersion,
      status: "CONCLUDED",
      companySharePercent: POLICY.companySharePercent,
    };
    const request: RequestRef = {
      id: seed.confirmed.requestId,
      status: "CONTRACT",
    };
    const refs = refsOf(
      application,
      no,
      seed.termsVersion,
      contract,
      request.id,
    );
    condition.confirmation = {
      confirmedAt: seed.confirmed.at,
      confirmedBy: seed.assignee,
      refs,
      draft: { ...draft },
      checks: checksOf({
        application,
        draft,
        policy: condition.policy,
        contract,
        request,
      }),
    };
    condition.history.push({
      at: seed.confirmed.at,
      actor: seed.assignee,
      action: "조건 확정",
      note: confirmationNote(refs),
    });
  }
  return condition;
}

const globalStore = globalThis as typeof globalThis & {
  __offeringTermsStoreV4?: Map<string, Condition>;
};

function store(): Map<string, Condition> {
  if (!globalStore.__offeringTermsStoreV4) {
    const map = new Map<string, Condition>();
    SEEDS.forEach((seed, index) => {
      const condition = buildSeed(seed, index + 1);
      if (condition) map.set(condition.applicationId, condition);
    });
    globalStore.__offeringTermsStoreV4 = map;
    // 확정 완료 시드는 상품 설정(발행 조건·구조·청약한도)에도 반영해 둔다.
    for (const condition of map.values()) {
      if (condition.status !== "CONFIRMED") continue;
      const application = getApplication(condition.applicationId);
      if (!application) continue;
      try {
        applyToProduct(application, condition.draft, condition.assignee);
      } catch {
        // 시연 데이터 반영에 실패해도 목록은 보여 준다.
      }
    }
  }
  const map = globalStore.__offeringTermsStoreV4;
  // 이후 새로 승인된 사업은 조건 검토 중으로 목록에 들어온다.
  for (const application of listApprovedApplications()) {
    if (map.has(application.id)) continue;
    const now = new Date().toISOString();
    map.set(application.id, {
      applicationId: application.id,
      productNo: productNo(map.size + 1),
      status: "REVIEWING",
      assignee: REVIEWER,
      registeredAt: now,
      termsVersion: 1,
      draft: defaultDraftFor(application),
      policy: policySnapshot(),
      history: [
        {
          at: now,
          actor: REVIEWER,
          action: "조건 작성",
          note: "사업 심사 승인 건 기준으로 발행·공모 조건 작성 시작 · 공모 조건 v1",
        },
      ],
    });
  }
  return map;
}

/** 다른 화면이 "조건 확정 상품"을 읽기 전에 예시 데이터가 반영되도록 한다. */
export function ensureTermsSeeded() {
  store();
}

// ── 조회 ───────────────────────────────────────────────────

/** 조건을 확정한 상품의 상품번호. 공개 관리 화면이 같은 번호를 쓴다. */
export function confirmedProductNos(): Map<string, string> {
  const map = new Map<string, string>();
  for (const condition of store().values()) {
    if (condition.status === "CONFIRMED")
      map.set(condition.applicationId, condition.productNo);
  }
  return map;
}

/** 확정된 조건의 입력값(청약 기간 등). 확정 전이면 작성 중인 값이다. */
export function draftOf(applicationId: string): TermsDraft | undefined {
  const condition = store().get(applicationId);
  return condition?.confirmation?.draft ?? condition?.draft;
}

/** 확정된 공모 조건의 연결 정보(공모 조건 버전 등). 다음 업무 단계가 확정 조건을 참조할 때 쓴다. */
export function confirmationOf(
  applicationId: string,
): Confirmation | undefined {
  return store().get(applicationId)?.confirmation;
}

export interface ConditionRow {
  condition: Condition;
  application: Application;
}

function toRow(condition: Condition): ConditionRow | null {
  const application = getApplication(condition.applicationId);
  return application ? { condition, application } : null;
}

function includes(haystack: string, needle?: string) {
  const text = needle?.trim().toLowerCase();
  return !text || haystack.toLowerCase().includes(text);
}

type TermsFilter = Omit<TermsQuery, "status" | "page" | "size">;

function matches(row: ConditionRow, filter: TermsFilter) {
  if (!includes(row.application.project.title, filter.title)) return false;
  if (!includes(row.application.company.name, filter.company)) return false;
  if (filter.type && filter.type !== SECURITY_TYPE) return false;
  const date = kstDateKey(row.condition.registeredAt);
  return (
    (!filter.from || date >= filter.from) && (!filter.to || date <= filter.to)
  );
}

function allRows(): ConditionRow[] {
  return [...store().values()]
    .map(toRow)
    .filter((row): row is ConditionRow => row !== null)
    .sort(
      (a, b) =>
        b.condition.registeredAt.localeCompare(a.condition.registeredAt) ||
        a.condition.productNo.localeCompare(b.condition.productNo),
    );
}

export function searchConditions(query: TermsQuery): {
  items: ConditionRow[];
  totalCount: number;
} {
  const filtered = allRows()
    .filter((row) => matches(row, query))
    .filter((row) => !query.status || row.condition.status === query.status);
  const start = (query.page - 1) * query.size;
  return {
    items: filtered.slice(start, start + query.size),
    totalCount: filtered.length,
  };
}

export function countConditionsByStatus(
  filter: TermsFilter,
): Record<TermStatus | "ALL", number> {
  const counts = Object.fromEntries(
    [...TERM_STATUSES, "ALL"].map((key) => [key, 0]),
  ) as Record<TermStatus | "ALL", number>;
  for (const row of allRows()) {
    if (!matches(row, filter)) continue;
    counts[row.condition.status] += 1;
    counts.ALL += 1;
  }
  return counts;
}

export function getConditionRow(no: string): ConditionRow | null {
  const condition = [...store().values()].find((item) => item.productNo === no);
  return condition ? toRow(condition) : null;
}

/** 이 상품의 발행 신청·투자계약의 현재 상태 */
export function contextOf(application: Application): {
  contract?: ContractRef;
  request?: RequestRef;
} {
  const contract = contractOf(application.id);
  const request = activeRequestOf(application.id);
  return {
    contract: contract
      ? {
          id: contract.id,
          version: contract.version,
          status: contract.status,
          companySharePercent: contract.companySharePercent,
          consentedBy: contract.consent?.by,
        }
      : undefined,
    request: request ? { id: request.id, status: request.status } : undefined,
  };
}

function liveChecks(
  application: Application,
  condition: Condition,
): TermCheck[] {
  const input: CheckInput = {
    application,
    draft: condition.draft,
    policy: condition.policy,
    ...contextOf(application),
  };
  return checksOf(input);
}

/** 조건 검토 결과. 확정된 조건은 확정 당시의 결과를, 그 외에는 지금의 입력값과 업무 상태로 계산한 결과를 돌려준다. */
export function checksForRow({
  condition,
  application,
}: ConditionRow): TermCheck[] {
  return condition.confirmation?.checks ?? liveChecks(application, condition);
}

// ── 저장·상태 변경 ─────────────────────────────────────────

function mustGet(no: string): Condition {
  const condition = [...store().values()].find((item) => item.productNo === no);
  if (!condition)
    throw new TermsRuleError("TRM-404", "상품을 찾을 수 없습니다.");
  return condition;
}

function assertStatus(
  condition: Condition,
  allowed: TermStatus[],
  action: string,
) {
  if (!allowed.includes(condition.status)) {
    throw new TermsRuleError(
      "TRM-409",
      `현재 상태에서는 ${action}할 수 없습니다. 화면을 새로고침해 최신 상태를 확인해 주세요.`,
    );
  }
}

function record(
  condition: Condition,
  actor: string,
  action: string,
  note?: string,
) {
  condition.history.push({ at: new Date().toISOString(), actor, action, note });
}

function validateDraft(draft: TermsDraft) {
  if (!isPositiveInteger(draft.unitPriceWon)) {
    throw new TermsRuleError(
      "TRM-001",
      "1좌 금액은 1원 이상의 정수로 입력해 주세요.",
    );
  }
  if (!isPositiveInteger(draft.units)) {
    throw new TermsRuleError(
      "TRM-001",
      "모집 좌수는 1좌 이상의 정수로 입력해 주세요.",
    );
  }
  for (const value of [
    draft.offerFrom,
    draft.offerTo,
    draft.allocationDate,
    draft.paymentDate,
  ]) {
    if (value !== "" && !isRealDate(value)) {
      throw new TermsRuleError("TRM-002", "날짜 형식이 올바르지 않습니다.");
    }
  }
  if (draft.memo.trim().length > MEMO_MAX) {
    throw new TermsRuleError(
      "TRM-004",
      `조건 설정 메모는 ${MEMO_MAX}자 이내로 입력해 주세요.`,
    );
  }
}

/** 임시 저장. 값이 바뀌면 공모 조건 버전이 1 오르고, 승인 대기였다면 조건 검토 중으로 돌아간다. 확정은 하지 않는다. */
export function saveDraft(no: string, draft: TermsDraft, actor: string) {
  const condition = mustGet(no);
  assertStatus(condition, ["REVIEWING", "PENDING"], "조건을 저장");
  validateDraft(draft);
  const next: TermsDraft = { ...draft, memo: draft.memo.trim() };
  if (JSON.stringify(next) === JSON.stringify(condition.draft)) return;
  condition.draft = next;
  condition.termsVersion += 1;
  if (condition.status === "PENDING") {
    condition.status = "REVIEWING";
    record(
      condition,
      actor,
      "조건 수정",
      `공모 조건 v${condition.termsVersion} · 승인 대기에서 조건 검토 중으로 되돌림`,
    );
  } else {
    record(
      condition,
      actor,
      "임시 저장",
      `공모 조건 v${condition.termsVersion}`,
    );
  }
}

function assertAllChecks(checks: TermCheck[]) {
  const unmet = checks.filter((check) => !check.ok);
  if (unmet.length > 0) {
    throw new TermsRuleError(
      "TRM-422",
      `검토 항목을 모두 충족해야 합니다. ${unmet.map((check) => `${check.label}: ${check.detail}`).join(" / ")}`,
    );
  }
}

// 시연 영상에서 기업 승인을 기다리지 않도록, 이 사업은 검토 요청 즉시 기업이 승인한 것으로 보고 조건을 확정한다.
const DEMO_AUTO_CONFIRM_APPLICATIONS = ["APP-2611-0020"];

/** 검토 요청: 필수 입력과 조건 유효성을 확인하고 승인 대기 상태로 바꾼다. 별도 전자결재는 없다. */
export function requestReview(no: string, actor: string) {
  const condition = mustGet(no);
  assertStatus(condition, ["REVIEWING"], "검토를 요청");
  const application = getApplication(condition.applicationId);
  if (!application)
    throw new TermsRuleError("TRM-404", "연결된 사업을 찾을 수 없습니다.");
  const autoConfirm = DEMO_AUTO_CONFIRM_APPLICATIONS.includes(
    condition.applicationId,
  );
  if (autoConfirm) completeReviewForDemo(application.id, REVIEWER);
  assertAllChecks(
    liveChecks(getApplication(application.id) ?? application, condition),
  );
  condition.status = "PENDING";
  record(condition, actor, "검토 요청", `공모 조건 v${condition.termsVersion}`);
  if (autoConfirm) {
    record(condition, actor, "기업 승인", "시연: 기업이 승인한 것으로 처리");
    confirmConditions(no, actor);
  }
}

/** 확정한 조건을 상품 설정(발행 조건·공동사업 구조·청약한도)에 반영한다. 뒤 단계가 이 설정을 읽는다. */
function applyToProduct(
  application: Application,
  draft: TermsDraft,
  actor: string,
) {
  const product = getProduct(application.id);
  if (!product)
    throw new TermsRuleError(
      "TRM-404",
      "승인된 사업이 아니어서 상품을 만들 수 없습니다.",
    );
  if (isProductReady(product.settings)) return;

  const derived = deriveOffer(draft);
  if (!derived)
    throw new TermsRuleError(
      "TRM-422",
      "1좌 금액과 모집 좌수가 올바르지 않습니다.",
    );

  saveOfferingTerms(
    application.id,
    {
      totalAmountWon: derived.targetWon,
      unitPriceWon: draft.unitPriceWon,
      units: draft.units,
      minSuccessRatePercent: String(POLICY.minSuccessRatePercent),
      minUnits: derived.minUnits,
    },
    actor,
  );
  saveJointVentureStructure(
    application.id,
    {
      operator: application.company.name,
      distributionBasis: "REVENUE",
      settlementCycle: "QUARTERLY",
      companyShareBp: String(POLICY.companySharePercent * 100),
      investorShareBp: String(POLICY.investorSharePercent * 100),
      description: `사업 매출의 ${POLICY.investorSharePercent}%를 투자자 몫으로 정산합니다.`,
      confirmsJointBusiness: true,
      confirmsProfitAttribution: true,
    },
    actor,
  );
  saveSubscriptionLimit(
    application.id,
    {
      perInvestorLimitWon: derived.limitWon,
      basis: `개인 누적 청약한도 ${POLICY.individualLimitPercent}% (정수 좌 기준)`,
    },
    actor,
  );
}

/** 조건 확정: 모든 검토 항목을 통과해야 하며, 확정 당시의 공모 조건 버전과 계약 버전을 함께 저장하고 잠근다. */
export function confirmConditions(no: string, actor: string) {
  const condition = mustGet(no);
  assertStatus(condition, ["PENDING"], "조건을 확정");
  const application = getApplication(condition.applicationId);
  if (!application)
    throw new TermsRuleError("TRM-404", "연결된 사업을 찾을 수 없습니다.");

  const context = contextOf(application);
  const checks = liveChecks(application, condition);
  assertAllChecks(checks);
  if (!context.contract || !context.request) {
    throw new TermsRuleError(
      "TRM-422",
      "발행 신청 또는 투자계약 정보를 찾을 수 없습니다.",
    );
  }

  try {
    applyToProduct(application, condition.draft, actor);
  } catch (error) {
    if (error instanceof TermsRuleError) throw error;
    const message =
      error instanceof Error
        ? error.message
        : "상품 설정에 반영하지 못했습니다.";
    throw new TermsRuleError("TRM-423", message);
  }

  const refs = refsOf(
    application,
    condition.productNo,
    condition.termsVersion,
    context.contract,
    context.request.id,
  );
  condition.confirmation = {
    confirmedAt: new Date().toISOString(),
    confirmedBy: actor,
    refs,
    draft: { ...condition.draft },
    checks,
  };
  condition.status = "CONFIRMED";
  const derived = deriveOffer(condition.draft);
  record(condition, actor, "조건 확정", confirmationNote(refs));
  appendHistory(
    application.id,
    actor,
    "발행·공모 조건 확정",
    `${condition.productNo} · 목표 ${derived ? formatWon(derived.targetWon) : "-"} · 공모 조건 v${refs.termsVersion}`,
  );
}
