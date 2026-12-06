import type { components, paths } from "@/shared/api/schema";

type Schemas = components["schemas"];
export type ProjectStatus = Schemas["ProjectStatus"];
export type Tone = "gray" | "blue" | "ok" | "warn" | "red";
export type StatusLabel = { label: string; tone: Tone };
type Labels<K extends string> = Record<K, StatusLabel>;

export const PROJECT_STATUS: Labels<ProjectStatus> = {
  DRAFT: { label: "작성 중", tone: "gray" },
  SUBMITTED: { label: "심사 접수", tone: "blue" },
  UNDER_REVIEW: { label: "심사 중", tone: "blue" },
  SUPPLEMENT_REQUIRED: { label: "보완 요청", tone: "warn" },
  APPROVED: { label: "승인", tone: "ok" },
  REJECTED: { label: "반려", tone: "red" },
  IN_PROGRESS: { label: "진행 중", tone: "ok" },
  COMPLETED: { label: "종료", tone: "gray" },
};

export const DOC_TYPES = {
  BUSINESS_PLAN: "사업계획서",
  COST_ESTIMATE: "비용 산출서",
  CONTRACT: "계약서",
  OTHER: "기타",
} as const;
export type DocType = keyof typeof DOC_TYPES;

type ReportItem =
  paths["/api/v1/projects/{id}/performance-reports"]["get"]["responses"][200]["content"]["application/json"]["items"][number];
type ContractStatus = Schemas["ContractStatus"];
type AllocationFailureReason = Schemas["AllocationFailureReason"];

// 서버가 명세에 없는 값을 보내도 원문 대신 이 라벨을 보여 준다.
export const UNKNOWN_STATUS: StatusLabel = { label: "확인 필요", tone: "gray" };

export function statusLabel<K extends string>(
  labels: Labels<K>,
  value: string | null | undefined,
): StatusLabel {
  return value != null && Object.hasOwn(labels, value)
    ? labels[value as K]
    : UNKNOWN_STATUS;
}

export const CONTRACT_STATUS: Labels<ContractStatus> = {
  PROPOSED: { label: "동의 대기", tone: "blue" },
  ACCEPTED: { label: "동의 완료", tone: "ok" },
  SUPERSEDED: { label: "새 조건으로 대체", tone: "gray" },
  REJECTED: { label: "거절", tone: "red" },
};

export const OFFERING_STATUS: Labels<Schemas["OfferingStatus"]> = {
  DRAFT: { label: "공모 준비", tone: "gray" },
  FILING_PENDING: { label: "증권신고 심사 중", tone: "blue" },
  FILING_APPROVED: { label: "신고 효력 발생", tone: "blue" },
  PUBLISHED: { label: "공모 공고", tone: "blue" },
  OPEN: { label: "청약 진행", tone: "blue" },
  CLOSED: { label: "청약 마감", tone: "blue" },
  ALLOCATED: { label: "배정 완료", tone: "blue" },
  PAYMENT_CONFIRMED: { label: "납입 확정", tone: "blue" },
  COMPLETED: { label: "공모 완료", tone: "ok" },
  CANCELLED: { label: "공모 취소", tone: "red" },
};

export const ALLOCATION_FAILURE: Record<AllocationFailureReason, string> = {
  SUBSCRIPTION_SHORTFALL: "모집 미달",
  PAYMENT_SHORTFALL: "납입 미달",
};

export function failureReasonLabel(value: string | null | undefined) {
  if (value == null) return "-";
  return Object.hasOwn(ALLOCATION_FAILURE, value)
    ? ALLOCATION_FAILURE[value as AllocationFailureReason]
    : UNKNOWN_STATUS.label;
}

export const ISSUANCE_STATUS: Labels<Schemas["IssuanceStatus"]> = {
  PENDING: { label: "발행 대기", tone: "gray" },
  WAITING_APPROVAL: { label: "발행 승인 대기", tone: "blue" },
  PROCESSING: { label: "발행 처리 중", tone: "blue" },
  RECONCILING: { label: "발행 대사 중", tone: "blue" },
  COMPLETED: { label: "발행 완료", tone: "ok" },
  FAILED: { label: "발행 실패", tone: "red" },
  ON_HOLD: { label: "발행 보류", tone: "warn" },
};

export const FUNDING_STATUS: Labels<Schemas["FundingSettlementStatus"]> = {
  PENDING: { label: "지급 대기", tone: "gray" },
  PROCESSING: { label: "지급 처리 중", tone: "blue" },
  PAID: { label: "지급 완료", tone: "ok" },
  FAILED: { label: "지급 실패", tone: "red" },
};

export const SECURITY_STATUS: Labels<Schemas["SecurityLifecycleStatus"]> = {
  PREPARING: { label: "발행 준비", tone: "gray" },
  READY_FOR_ISSUANCE: { label: "발행 대기", tone: "gray" },
  ISSUING: { label: "발행 중", tone: "blue" },
  ISSUED: { label: "발행 완료", tone: "ok" },
  CLOSING: { label: "종료 절차 중", tone: "blue" },
  REDEEMING: { label: "소각 중", tone: "blue" },
  EXTINGUISHED: { label: "권리 소멸", tone: "gray" },
  CANCELLED: { label: "발행 취소", tone: "red" },
};

export const CLOSEOUT_STATUS: Labels<Schemas["CloseoutStatus"]> = {
  PENDING: { label: "종료 전", tone: "gray" },
  PREPARING: { label: "종료 준비", tone: "blue" },
  BLOCKED: { label: "종료 보류", tone: "warn" },
  PAUSING: { label: "거래 정지 중", tone: "blue" },
  WAITING_APPROVAL: { label: "소각 승인 대기", tone: "blue" },
  REDEEMING: { label: "소각 중", tone: "blue" },
  RECONCILING: { label: "최종 대사 중", tone: "blue" },
  COMPLETED: { label: "종료 완료", tone: "ok" },
  FAILED: { label: "종료 실패", tone: "red" },
};

export const REVIEW_STATUS: Labels<Schemas["ProjectReviewStatus"]> = {
  RECEIVED: { label: "심사 접수", tone: "blue" },
  UNDER_REVIEW: { label: "심사 중", tone: "blue" },
  SUPPLEMENT_REQUIRED: { label: "보완 요청", tone: "warn" },
  APPROVED: { label: "승인", tone: "ok" },
  REJECTED: { label: "반려", tone: "red" },
};

export const REPORT_STATUS: Labels<ReportItem["reviewStatus"]> = {
  SUBMITTED: { label: "검토 대기", tone: "gray" },
  UNDER_REVIEW: { label: "검토 중", tone: "blue" },
  APPROVED: { label: "승인", tone: "ok" },
  REJECTED: { label: "반려", tone: "red" },
};

// CONFIRMED·COMPLETED는 roundDisplay가 지급 요청 여부와 지급액으로 다시 나눈다.
export const DISTRIBUTION_STATUS: Labels<Schemas["DistributionRoundStatus"]> = {
  PENDING: { label: "산정 대기", tone: "gray" },
  CALCULATED: { label: "산정 완료", tone: "gray" },
  CONFIRMED: { label: "지급 요청 전", tone: "blue" },
  PAYING: { label: "지급 중", tone: "blue" },
  COMPLETED: { label: "지급 완료", tone: "ok" },
  ON_HOLD: { label: "보류", tone: "warn" },
};

interface RoundView {
  status: string;
  payoutRequestId: string | null;
  totalPayableAmount: string;
}

/** 확정 이후는 지급 요청 ID가 있느냐로, 완료는 지급액이 0원이냐로 나눠 보여 준다. */
export function roundDisplay(round: RoundView): StatusLabel {
  if (round.status === "CONFIRMED" && round.payoutRequestId)
    return { label: "지급 요청 접수", tone: "blue" };
  if (round.status === "COMPLETED" && round.totalPayableAmount === "0")
    return { label: "지급 대상 없음", tone: "ok" };
  return statusLabel(DISTRIBUTION_STATUS, round.status);
}

export const EVENT_TYPE: Record<string, string> = {
  ISSUE: "발행",
  TRANSFER: "이전",
  BURN: "소멸",
};

export const dateTime = (value: string | null | undefined) => {
  if (!value) return "-";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "-";
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(d);
};

export const dateOnly = (value: string | null | undefined) =>
  value && /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? value
    : dateTime(value).slice(0, 10);
