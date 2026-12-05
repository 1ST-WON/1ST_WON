import type { ApplicationStatus } from "./types";

/** 사업 심사 관리 화면의 탭. 심사 상태와 1:1로 대응한다. */
export const REVIEW_STAGES = [
  "RECEIVED",
  "SUPPLEMENT",
  "APPROVED",
  "REJECTED",
] as const;
export type ReviewStage = (typeof REVIEW_STAGES)[number];

export const REVIEW_STAGE_LABELS: Record<ReviewStage, string> = {
  RECEIVED: "심사 대기",
  SUPPLEMENT: "보완 대기",
  APPROVED: "승인",
  REJECTED: "반려",
};

export function isReviewStage(value: unknown): value is ReviewStage {
  return (
    typeof value === "string" &&
    (REVIEW_STAGES as readonly string[]).includes(value)
  );
}

export function stageOf(status: ApplicationStatus): ReviewStage {
  return status;
}

export const PATENT_COMMERCIALIZATION_CATEGORY = "특허/IP 사업화";

export const PROJECT_CATEGORIES = [
  PATENT_COMMERCIALIZATION_CATEGORY,
  "신제품 양산",
  "콘텐츠 제작",
] as const;

/** 상태 변경 가능 여부 */
export const OPEN_STATUSES: ApplicationStatus[] = ["RECEIVED", "SUPPLEMENT"];
