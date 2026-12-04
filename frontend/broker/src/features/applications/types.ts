export const APPLICATION_STATUSES = [
  "RECEIVED",
  "REVIEW",
  "SUPPLEMENT",
  "PENDING_APPROVAL",
  "APPROVED",
  "REJECTED",
] as const;

export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

export const STATUS_LABELS: Record<ApplicationStatus, string> = {
  RECEIVED: "심사 접수",
  REVIEW: "서류 검토",
  SUPPLEMENT: "보완 요청",
  PENDING_APPROVAL: "결재 대기",
  APPROVED: "승인",
  REJECTED: "반려",
};

export function isApplicationStatus(
  value: unknown,
): value is ApplicationStatus {
  return (
    typeof value === "string" &&
    (APPLICATION_STATUSES as readonly string[]).includes(value)
  );
}

export type DocumentStatus = "UNCHECKED" | "CONFIRMED" | "NEEDS_FIX";

export const DOCUMENT_STATUS_LABELS: Record<DocumentStatus, string> = {
  UNCHECKED: "미확인",
  CONFIRMED: "확인 완료",
  NEEDS_FIX: "보완 필요",
};

export interface OcrField {
  label: string;
  value: string;
}

export interface ApplicationDocument {
  id: string;
  name: string;
  submittedAt: string;
  status: DocumentStatus;
  ocr: OcrField[];
}

export type ChecklistResult = "MET" | "NOT_MET";

export const CHECKLIST_RESULT_LABELS: Record<ChecklistResult, string> = {
  MET: "충족",
  NOT_MET: "미충족",
};

export interface ChecklistItem {
  id: string;
  category: string;
  label: string;
  guide: string;
  result: ChecklistResult | null;
  opinion: string;
  updatedBy?: string;
  updatedAt?: string;
}

export interface ChecklistEntryInput {
  itemId: string;
  result: ChecklistResult | null;
  opinion: string;
}

export type IpValuationStatus =
  "NOT_REGISTERED" | "IN_REVIEW" | "RETURNED" | "APPROVED" | "FAILED";

export const IP_VALUATION_LABELS: Record<IpValuationStatus, string> = {
  NOT_REGISTERED: "요청 전",
  IN_REVIEW: "승인 대기",
  RETURNED: "반려 · 재등록 필요",
  APPROVED: "승인 완료",
  FAILED: "평가 실패 · 재요청 필요",
};

export const IP_VALUATION_METHODS = ["INCOME", "MARKET", "COST"] as const;

export type IpValuationMethod = (typeof IP_VALUATION_METHODS)[number];

export const IP_VALUATION_METHOD_LABELS: Record<IpValuationMethod, string> = {
  INCOME: "수익접근법",
  MARKET: "시장접근법",
  COST: "원가접근법",
};

export interface EvidenceFile {
  name: string;
  sizeBytes: string;
  uploadedAt: string;
}

/** 외부 평가 요청의 처리 단계: 요청 → 처리 중 → 완료 또는 실패 */
export type ValuationStep = "REQUESTED" | "PROCESSING" | "COMPLETED" | "FAILED";

export const VALUATION_STEP_LABELS: Record<ValuationStep, string> = {
  REQUESTED: "요청",
  PROCESSING: "처리 중",
  COMPLETED: "완료",
  FAILED: "실패",
};

export interface IpValuation {
  status: IpValuationStatus;
  /** 평가 회차. 반려·실패 뒤 다시 요청하면 1씩 오른다. */
  round?: number;
  /** 현재 회차의 처리 단계 기록 */
  process?: Array<{ at: string; step: ValuationStep; note?: string }>;
  failReason?: string;
  evaluator?: string;
  evaluatedOn?: string;
  amountWon?: string;
  method?: IpValuationMethod;
  memo?: string;
  evidence?: EvidenceFile;
  /** 외부 평가기관의 결과 수신 */
  registeredBy?: string;
  registeredAt?: string;
  /** 증권사의 외부 평가 요청 */
  requestedBy?: string;
  requestedAt?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  returnReason?: string;
}

/** 기업이 제출한 서류 묶음의 한 버전. 보완 제출마다 새 버전이 생기고 이전 버전은 그대로 보존된다. */
export interface SubmissionVersion {
  version: number;
  submittedAt: string;
  kind: "최초 제출" | "보완 제출";
  note?: string;
  documents: Array<{
    id: string;
    name: string;
    submittedAt: string;
    status: DocumentStatus;
  }>;
}

/** 승인 대기 전에 반려되거나 실패해 보존된 이전 평가 회차 */
export interface ValuationRoundRecord {
  round: number;
  evaluator?: string;
  evaluatedOn?: string;
  amountWon?: string;
  outcome: "RETURNED" | "FAILED";
  reason?: string;
  requestedAt?: string;
}

export interface HistoryEntry {
  at: string;
  actor: string;
  action: string;
  note?: string;
}

export interface Application {
  id: string;
  submittedAt: string;
  status: ApplicationStatus;
  assignee: string;
  company: {
    name: string;
    ceo: string;
    businessNumber: string;
    industry: string;
    foundedOn: string;
  };
  project: {
    title: string;
    category: string;
    summary: string;
  };
  /**
   * 사업 심사에서 확정한 승인 조달금액(승인된 신청만). 기업 희망 금액(offer)과 모의 가치평가 금액(ipValuation)과 별개다.
   * Mock 필드: 실제 API 명세에서 필드명을 확인해 교체한다.
   */
  approvedAmountWon?: string;
  /** 심사 책임자가 승인할 때 남긴 사유 */
  approvalReason?: string;
  /** 승인에 사용한 평가 회차 */
  approvedValuationRound?: number;
  /** 지금 심사 중인 제출 버전 */
  submissionVersion: number;
  /** 제출 버전 전체(오래된 순) */
  submissions: SubmissionVersion[];
  /** 이전 평가 회차 기록(오래된 순) */
  valuationRounds?: ValuationRoundRecord[];
  offer: {
    /** 사업계획서의 총사업비. 기업 자체부담금 산정에 쓴다. */
    projectCostWon: string;
    targetAmountWon: string;
    unitPriceWon: string;
    /** 기업이 제안한 최소 성립 비율(%, 70~100 정수) */
    minSuccessRatePercent: string;
  };
  checklist: ChecklistItem[];
  ipValuation: IpValuation;
  documents: ApplicationDocument[];
  history: HistoryEntry[];
}

export interface Page<T> {
  items: T[];
  page: number;
  size: number;
  totalCount: number;
}

export type ActionResult = { ok: true } | { ok: false; message: string };
