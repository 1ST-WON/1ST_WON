import type { components } from "@/shared/api/schema";

export type ProjectStatus = components["schemas"]["ProjectStatus"];
export type Tone = "gray" | "blue" | "ok" | "warn" | "red";

export const PROJECT_STATUS: Record<
  ProjectStatus,
  { label: string; tone: Tone }
> = {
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

export const OFFERING_STATUS: Record<string, { label: string; tone: Tone }> = {
  READY: { label: "공모 준비", tone: "gray" },
  OPEN: { label: "청약 진행", tone: "blue" },
  ALLOCATED: { label: "배정 완료", tone: "ok" },
  COMPLETED: { label: "납입 확정", tone: "ok" },
};

export const REVIEW_STATUS: Record<string, { label: string; tone: Tone }> = {
  RECEIVED: { label: "심사 접수", tone: "blue" },
  SUBMITTED: { label: "심사 접수", tone: "blue" },
  UNDER_REVIEW: { label: "심사 중", tone: "blue" },
  SUPPLEMENT_REQUIRED: { label: "보완 요청", tone: "warn" },
  APPROVED: { label: "승인", tone: "ok" },
  REJECTED: { label: "반려", tone: "red" },
};

export const REPORT_STATUS: Record<string, { label: string; tone: Tone }> = {
  SUBMITTED: { label: "검토 대기", tone: "gray" },
  UNDER_REVIEW: { label: "검토 중", tone: "blue" },
  APPROVED: { label: "승인", tone: "ok" },
  REJECTED: { label: "반려", tone: "red" },
};

interface RoundView {
  status: string;
  payoutRequestId: string | null;
  totalPayableAmount: string;
}

/** 확정 이후는 지급 요청 ID가 있느냐로, 완료는 지급액이 0원이냐로 나눠 보여 준다. */
export function roundDisplay(round: RoundView): { label: string; tone: Tone } {
  switch (round.status) {
    case "CALCULATED":
      return { label: "산정 완료", tone: "gray" };
    case "CONFIRMED":
      return round.payoutRequestId
        ? { label: "지급 요청 접수", tone: "blue" }
        : { label: "지급 요청 전", tone: "blue" };
    case "COMPLETED":
      return round.totalPayableAmount === "0"
        ? { label: "지급 대상 없음", tone: "ok" }
        : { label: "지급 완료", tone: "ok" };
    case "ON_HOLD":
      return { label: "보류", tone: "warn" };
    default:
      return { label: round.status, tone: "gray" };
  }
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
