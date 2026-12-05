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
  SUBMITTED: { label: "심사 접수", tone: "blue" },
  UNDER_REVIEW: { label: "심사 중", tone: "blue" },
  SUPPLEMENT_REQUIRED: { label: "보완 요청", tone: "warn" },
  APPROVED: { label: "승인", tone: "ok" },
  REJECTED: { label: "반려", tone: "red" },
};

export const DISTRIBUTION_STATUS: Record<
  string,
  { label: string; tone: Tone }
> = {
  CONFIRMED: { label: "분배 확정", tone: "blue" },
  PAYING: { label: "지급 처리 중", tone: "blue" },
  ON_HOLD: { label: "지급 보류", tone: "warn" },
  COMPLETED: { label: "지급 완료", tone: "ok" },
};

export const EVENT_TYPE: Record<string, string> = {
  ISSUE: "발행",
  TRANSFER: "이전",
  BURN: "소멸",
};

export const dateTime = (value: string | null | undefined) => {
  if (!value) return "-";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "-";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
};

export const dateOnly = (value: string | null | undefined) =>
  dateTime(value).slice(0, 10);
