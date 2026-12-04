import { formatWon } from "@/shared/lib/money";
import { kstDateKey } from "@/shared/lib/datetime";
import { checklistProgress, IP_APPROVAL_ITEM_ID } from "./checklist";
import { createSeedApplications } from "./seed";
import { REVIEW_STAGES, stageOf, type ReviewStage } from "./stage";
import { mockExternalValuation, shouldMockFail } from "./valuation";
import {
  CHECKLIST_RESULT_LABELS,
  type Application,
  type ApplicationStatus,
  type ChecklistEntryInput,
  type DocumentStatus,
  type IpValuationStatus,
  type Page,
} from "./types";

export class ApplicationRuleError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

const globalStore = globalThis as typeof globalThis & {
  __applicationStoreV11?: Map<string, Application>;
};

function store(): Map<string, Application> {
  if (!globalStore.__applicationStoreV11) {
    globalStore.__applicationStoreV11 = new Map(
      createSeedApplications().map((application) => [
        application.id,
        application,
      ]),
    );
  }
  return globalStore.__applicationStoreV11;
}

export interface ReviewFilters {
  title?: string;
  company?: string;
  category?: string;
  from?: string;
  to?: string;
}

function includesText(haystack: string, needle?: string) {
  const text = needle?.trim().toLowerCase();
  return !text || haystack.toLowerCase().includes(text);
}

function matchesFilters(application: Application, filters: ReviewFilters) {
  if (!includesText(application.project.title, filters.title)) return false;
  if (!includesText(application.company.name, filters.company)) return false;
  if (filters.category && application.project.category !== filters.category)
    return false;
  const dateKey = kstDateKey(application.submittedAt);
  if (filters.from && dateKey < filters.from) return false;
  if (filters.to && dateKey > filters.to) return false;
  return true;
}

export function searchApplications(
  query: ReviewFilters & { stage?: ReviewStage; page: number; size: number },
): Page<Application> {
  const filtered = [...store().values()]
    .filter((application) => matchesFilters(application, query))
    .filter(
      (application) =>
        !query.stage || stageOf(application.status) === query.stage,
    )
    .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));

  const start = (query.page - 1) * query.size;
  return {
    items: filtered.slice(start, start + query.size),
    page: query.page,
    size: query.size,
    totalCount: filtered.length,
  };
}

/** 단계별 건수. 단계를 뺀 검색 조건은 그대로 적용한다. */
export function countByStage(
  filters: ReviewFilters,
): Record<ReviewStage | "ALL", number> {
  const counts = Object.fromEntries(
    [...REVIEW_STAGES, "ALL"].map((key) => [key, 0]),
  ) as Record<ReviewStage | "ALL", number>;
  for (const application of store().values()) {
    if (!matchesFilters(application, filters)) continue;
    counts[stageOf(application.status)] += 1;
    counts.ALL += 1;
  }
  return counts;
}

export function getApplication(id: string): Application | undefined {
  return store().get(id);
}

/** 승인된 신청(상품 설정 대상)을 최근 신청 순으로 돌려준다. */
export function listApprovedApplications(): Application[] {
  return [...store().values()]
    .filter((application) => application.status === "APPROVED")
    .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
}

/** 다른 기능(상품 설정 등)의 처리 이력을 신청 이력에 남긴다. 이력은 추가만 한다. */
export function appendHistory(
  id: string,
  actor: string,
  action: string,
  note?: string,
) {
  record(mustGet(id), actor, action, note);
}

export type ApprovalConditionKey = "documents" | "checklist" | "ip-valuation";

export interface ApprovalCondition {
  key: ApprovalConditionKey;
  label: string;
  met: boolean;
  detail: string;
}

const IP_CONDITION_DETAILS: Record<IpValuationStatus, string> = {
  FAILED: "평가 실패 · 재요청 필요",
  NOT_REGISTERED: "외부 평가 요청 전",
  IN_REVIEW: "평가 결과 승인 대기",
  RETURNED: "반려 · 재요청 필요",
  APPROVED: "심사 책임자 승인 완료",
};

export function approvalConditions(
  application: Application,
): ApprovalCondition[] {
  const confirmed = application.documents.filter(
    (doc) => doc.status === "CONFIRMED",
  ).length;
  const { done, total } = checklistProgress(application.checklist);
  return [
    {
      key: "documents",
      label: "서류 확인",
      met: confirmed === application.documents.length,
      detail: `${confirmed} / ${application.documents.length}건 확인 완료`,
    },
    {
      key: "checklist",
      label: "요건 체크리스트",
      met: done === total,
      detail: `${done} / ${total}개 항목 입력`,
    },
    {
      key: "ip-valuation",
      label: "IP 가치평가",
      met: application.ipValuation.status === "APPROVED",
      detail: IP_CONDITION_DETAILS[application.ipValuation.status],
    },
  ];
}

function mustGet(id: string): Application {
  const application = store().get(id);
  if (!application)
    throw new ApplicationRuleError("APP-404", "신청 건을 찾을 수 없습니다.");
  return application;
}

function assertStatus(
  application: Application,
  allowed: ApplicationStatus[],
  action: string,
) {
  if (!allowed.includes(application.status)) {
    throw new ApplicationRuleError(
      "APP-409",
      `현재 상태에서는 ${action}할 수 없습니다. 화면을 새로고침해 최신 상태를 확인해 주세요.`,
    );
  }
}

function record(
  application: Application,
  actor: string,
  action: string,
  note?: string,
) {
  application.history.push({
    at: new Date().toISOString(),
    actor,
    action,
    note,
  });
}

export function setDocumentStatus(
  id: string,
  documentId: string,
  status: DocumentStatus,
  actor: string,
) {
  const application = mustGet(id);
  assertStatus(application, ["REVIEW", "SUPPLEMENT"], "서류 상태를 변경");
  const document = application.documents.find((doc) => doc.id === documentId);
  if (!document)
    throw new ApplicationRuleError("APP-404", "서류를 찾을 수 없습니다.");
  if (document.status === status) return;
  document.status = status;
  record(
    application,
    actor,
    status === "CONFIRMED"
      ? "서류 확인 완료"
      : status === "NEEDS_FIX"
        ? "서류 보완 필요 표시"
        : "서류 확인 취소",
    document.name,
  );
}

export function recordDocumentView(
  id: string,
  documentId: string,
  actor: string,
) {
  const application = mustGet(id);
  const document = application.documents.find((doc) => doc.id === documentId);
  if (!document)
    throw new ApplicationRuleError("APP-404", "서류를 찾을 수 없습니다.");
  record(application, actor, "서류 원본 열람", document.name);
}

export function requestSupplement(id: string, reason: string, actor: string) {
  const application = mustGet(id);
  assertStatus(
    application,
    ["REVIEW", "SUPPLEMENT", "PENDING_APPROVAL"],
    "보완 요청",
  );
  application.status = "SUPPLEMENT";
  record(application, actor, "보완 요청", reason);
}

/**
 * 기업 웹의 보완 제출 수신. 보완 요청 상태에서만 받으며, 제출할 때마다 새 제출 버전이 생기고 이전 버전은 보존된다.
 * 서류를 지정하지 않으면 보완 필요로 표시된 서류를 다시 낸 것으로 본다.
 */
export function receiveSupplement(
  id: string,
  input: { note?: string; documentIds?: string[] },
  nowIso: string,
) {
  const application = mustGet(id);
  assertStatus(application, ["SUPPLEMENT"], "보완 제출을 접수");
  const targets =
    input.documentIds && input.documentIds.length > 0
      ? input.documentIds
      : application.documents
          .filter((doc) => doc.status === "NEEDS_FIX")
          .map((doc) => doc.id);
  const unknown = targets.filter(
    (docId) => !application.documents.some((doc) => doc.id === docId),
  );
  if (unknown.length > 0)
    throw new ApplicationRuleError(
      "APP-404",
      `제출 대상 서류를 찾을 수 없습니다: ${unknown.join(", ")}`,
    );
  if (targets.length === 0)
    throw new ApplicationRuleError(
      "APP-422",
      "다시 제출할 서류가 없습니다. 제출할 서류를 지정해 주세요.",
    );

  for (const doc of application.documents) {
    if (!targets.includes(doc.id)) continue;
    doc.submittedAt = nowIso;
    doc.status = "UNCHECKED";
  }
  application.submissionVersion += 1;
  const note = input.note?.trim() || undefined;
  application.submissions.push({
    version: application.submissionVersion,
    submittedAt: nowIso,
    kind: "보완 제출",
    note,
    documents: application.documents.map((doc) => ({
      id: doc.id,
      name: doc.name,
      submittedAt: doc.submittedAt,
      status: doc.status,
    })),
  });
  application.status = "REVIEW";
  application.history.push({
    at: nowIso,
    actor: application.company.name,
    action: `보완 제출 (v${application.submissionVersion})`,
    note: [targets.length + "개 서류", note].filter(Boolean).join(" · "),
  });
}

export function submitForApproval(id: string, actor: string) {
  const application = mustGet(id);
  assertStatus(application, ["REVIEW", "SUPPLEMENT"], "결재 요청");
  const unmet = approvalConditions(application).filter(
    (condition) => !condition.met,
  );
  if (unmet.length > 0) {
    throw new ApplicationRuleError(
      "APP-422",
      `결재 요청 전에 확인이 필요합니다: ${unmet.map((condition) => condition.label).join(", ")}`,
    );
  }
  application.status = "PENDING_APPROVAL";
  record(application, actor, "결재 요청");
}

/** 승인할 때 확정하는 값: 승인 조달금액과 승인 사유 */
export interface ApprovalDecision {
  approvedAmountWon: string;
  reason: string;
}

const AMOUNT_PATTERN = /^[1-9][0-9]{0,17}$/;
const APPROVAL_REASON_MAX = 500;

/** 승인 조달금액이 규칙에 맞는지 확인한다: 1좌 금액의 배수, 기업 희망 금액 이하, 가치평가 금액 이하 */
function assertApprovalDecision(
  application: Application,
  decision: ApprovalDecision,
) {
  const { approvedAmountWon, reason } = decision;
  if (!AMOUNT_PATTERN.test(approvedAmountWon)) {
    throw new ApplicationRuleError(
      "APP-430",
      "승인 조달금액은 1원 이상의 정수로 입력해 주세요.",
    );
  }
  const amount = BigInt(approvedAmountWon);
  const { targetAmountWon, unitPriceWon } = application.offer;
  if (amount % BigInt(unitPriceWon) !== BigInt(0)) {
    throw new ApplicationRuleError(
      "APP-431",
      `승인 조달금액은 1좌 금액(${formatWon(unitPriceWon)})의 배수여야 합니다.`,
    );
  }
  if (amount > BigInt(targetAmountWon)) {
    throw new ApplicationRuleError(
      "APP-432",
      `승인 조달금액은 기업 희망 금액(${formatWon(targetAmountWon)})을 넘을 수 없습니다.`,
    );
  }
  const valuation = application.ipValuation.amountWon;
  if (valuation && amount > BigInt(valuation)) {
    throw new ApplicationRuleError(
      "APP-433",
      `승인 조달금액은 가치평가 금액(${formatWon(valuation)})을 넘을 수 없습니다.`,
    );
  }
  const text = reason.trim();
  if (text === "")
    throw new ApplicationRuleError("APP-434", "승인 사유를 입력해 주세요.");
  if (text.length > APPROVAL_REASON_MAX) {
    throw new ApplicationRuleError(
      "APP-434",
      `승인 사유는 ${APPROVAL_REASON_MAX}자 이내로 입력해 주세요.`,
    );
  }
}

export function approve(id: string, decision: ApprovalDecision, actor: string) {
  const application = mustGet(id);
  assertStatus(application, ["PENDING_APPROVAL"], "승인");
  const unmet = approvalConditions(application).filter(
    (condition) => !condition.met,
  );
  if (unmet.length > 0) {
    throw new ApplicationRuleError(
      "APP-422",
      `승인 조건을 충족하지 않았습니다: ${unmet.map((condition) => condition.label).join(", ")}`,
    );
  }
  assertApprovalDecision(application, decision);
  application.status = "APPROVED";
  // 승인에 사용한 평가 회차를 남긴다.
  application.approvedValuationRound = application.ipValuation.round ?? 1;
  application.approvedAmountWon = decision.approvedAmountWon;
  application.approvalReason = decision.reason.trim();
  record(
    application,
    actor,
    "승인",
    `승인 조달금액 ${formatWon(decision.approvedAmountWon)} · ${decision.reason.trim()}`,
  );
}

export function reject(id: string, reason: string, actor: string) {
  const application = mustGet(id);
  assertStatus(
    application,
    ["RECEIVED", "REVIEW", "SUPPLEMENT", "PENDING_APPROVAL"],
    "반려",
  );
  application.status = "REJECTED";
  record(application, actor, "반려", reason);
}

/** 접수된 신청을 심사 담당자가 받아 검토를 시작한다. */
export function receiveApplication(id: string, actor: string) {
  const application = mustGet(id);
  assertStatus(application, ["RECEIVED"], "심사 접수");
  application.status = "REVIEW";
  application.assignee = actor;
  record(application, actor, "심사 접수", "검토 시작");
}

/** 심사 확정: 결재 요청이 필요하면 함께 처리한 뒤 승인한다. 승인 조건은 그대로 검증한다. */
export function confirmReview(
  id: string,
  decision: ApprovalDecision,
  actor: string,
) {
  const application = mustGet(id);
  assertStatus(
    application,
    ["REVIEW", "SUPPLEMENT", "PENDING_APPROVAL"],
    "심사 확정",
  );
  // 승인 조달금액·사유가 잘못되면 결재 요청 상태도 바꾸지 않도록 먼저 확인한다.
  assertApprovalDecision(application, decision);
  if (application.status !== "PENDING_APPROVAL") submitForApproval(id, actor);
  approve(id, decision, actor);
}

const REVIEWABLE: ApplicationStatus[] = ["REVIEW", "SUPPLEMENT"];

export function saveChecklist(
  id: string,
  entries: ChecklistEntryInput[],
  actor: string,
): number {
  const application = mustGet(id);
  assertStatus(application, REVIEWABLE, "요건 체크리스트를 수정");

  const now = new Date().toISOString();
  const changed: string[] = [];
  for (const entry of entries) {
    const item = application.checklist.find(
      (candidate) => candidate.id === entry.itemId,
    );
    if (!item)
      throw new ApplicationRuleError(
        "CHECK-404",
        "체크리스트 항목을 찾을 수 없습니다.",
      );

    const opinion = entry.opinion.trim();
    if (entry.result !== null && opinion === "") {
      throw new ApplicationRuleError(
        "CHECK-001",
        `'${item.label}' 항목의 의견을 입력해 주세요.`,
      );
    }
    if (
      item.id === IP_APPROVAL_ITEM_ID &&
      entry.result === "MET" &&
      application.ipValuation.status !== "APPROVED"
    ) {
      throw new ApplicationRuleError(
        "CHECK-002",
        "IP 가치평가가 승인되지 않아 'IP 가치평가 승인 여부'를 충족으로 입력할 수 없습니다.",
      );
    }
    if (item.result === entry.result && item.opinion === opinion) continue;

    item.result = entry.result;
    item.opinion = opinion;
    item.updatedBy = actor;
    item.updatedAt = now;
    changed.push(
      `${item.label}: ${entry.result ? CHECKLIST_RESULT_LABELS[entry.result] : "미입력"}`,
    );
  }

  if (changed.length > 0)
    record(application, actor, "요건 체크리스트 입력", changed.join(", "));
  return changed.length;
}

/** 증권사 웹에서 외부 평가기관에 심사·가치평가를 요청한다. 요청해야 평가 결과가 생긴다. */
export function requestExternalValuation(id: string, actor: string) {
  const application = mustGet(id);
  assertStatus(application, REVIEWABLE, "외부 가치평가를 요청");

  const current = application.ipValuation;
  if (
    current.status !== "NOT_REGISTERED" &&
    current.status !== "RETURNED" &&
    current.status !== "FAILED"
  ) {
    throw new ApplicationRuleError(
      "IPV-409",
      "이미 평가 결과가 있습니다. 반려되었거나 실패한 경우에만 다시 요청할 수 있습니다.",
    );
  }

  // 반려되거나 실패한 이전 회차는 지우지 않고 보존한다.
  const round =
    (current.round ?? (current.status === "NOT_REGISTERED" ? 0 : 1)) + 1;
  if (current.status === "RETURNED" || current.status === "FAILED") {
    (application.valuationRounds ??= []).push({
      round: current.round ?? 1,
      evaluator: current.evaluator,
      evaluatedOn: current.evaluatedOn,
      amountWon: current.amountWon,
      outcome: current.status === "FAILED" ? "FAILED" : "RETURNED",
      reason:
        current.status === "FAILED" ? current.failReason : current.returnReason,
      requestedAt: current.requestedAt,
    });
  }

  const requestedAt = new Date().toISOString();
  record(
    application,
    actor,
    round > 1 ? `외부 가치평가 재요청 (${round}차)` : "외부 가치평가 요청",
    undefined,
  );

  if (shouldMockFail(application, round)) {
    const failedAt = new Date().toISOString();
    const reason = "평가기관 응답 오류로 평가 결과를 받지 못했습니다.";
    application.ipValuation = {
      status: "FAILED",
      round,
      requestedBy: actor,
      requestedAt,
      failReason: reason,
      process: [
        { at: requestedAt, step: "REQUESTED" },
        { at: requestedAt, step: "PROCESSING" },
        { at: failedAt, step: "FAILED", note: reason },
      ],
    };
    application.history.push({
      at: failedAt,
      actor: "한국IP평가원",
      action: "가치평가 실패",
      note: reason,
    });
    return;
  }

  const result = mockExternalValuation(
    application,
    kstDateKey(requestedAt),
    requestedAt,
  );

  // 모의 평가기관은 요청 즉시 결과를 돌려준다.
  const receivedAt = new Date().toISOString();
  application.ipValuation = {
    status: "IN_REVIEW",
    round,
    process: [
      { at: requestedAt, step: "REQUESTED" },
      { at: requestedAt, step: "PROCESSING" },
      { at: receivedAt, step: "COMPLETED", note: "결과 수신 · 승인 대기" },
    ],
    evaluator: result.evaluator,
    evaluatedOn: result.evaluatedOn,
    amountWon: result.amountWon,
    method: result.method,
    memo: result.memo,
    evidence: result.evidence,
    requestedBy: actor,
    requestedAt,
    registeredBy: result.evaluator,
    registeredAt: receivedAt,
  };
  application.history.push({
    at: receivedAt,
    actor: result.evaluator,
    action: "가치평가 결과 수신",
    note: "승인 대기",
  });
}

function assertReviewableValuation(
  application: Application,
  actor: string,
  action: string,
) {
  assertStatus(application, [...REVIEWABLE, "PENDING_APPROVAL"], action);
  const valuation = application.ipValuation;
  if (valuation.status !== "IN_REVIEW") {
    throw new ApplicationRuleError(
      "IPV-409",
      "승인 대기 중인 평가 결과가 없습니다. 화면을 새로고침해 최신 상태를 확인해 주세요.",
    );
  }
  if (valuation.registeredBy === actor) {
    throw new ApplicationRuleError(
      "IPV-403",
      "평가 결과를 등록한 사람은 승인·반려할 수 없습니다.",
    );
  }
  return valuation;
}

export function approveIpValuation(id: string, actor: string) {
  const application = mustGet(id);
  const valuation = assertReviewableValuation(
    application,
    actor,
    "IP 가치평가를 승인",
  );
  valuation.status = "APPROVED";
  valuation.reviewedBy = actor;
  valuation.reviewedAt = new Date().toISOString();
  valuation.returnReason = undefined;
  record(application, actor, "IP 가치평가 승인", valuation.evaluator);
}

export function returnIpValuation(id: string, reason: string, actor: string) {
  const application = mustGet(id);
  const valuation = assertReviewableValuation(
    application,
    actor,
    "IP 가치평가를 반려",
  );
  valuation.status = "RETURNED";
  valuation.reviewedBy = actor;
  valuation.reviewedAt = new Date().toISOString();
  valuation.returnReason = reason;
  record(application, actor, "IP 가치평가 반려", reason);
}
