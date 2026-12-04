import type { ApplicationStatus } from "./types";

/** 사업 심사 관리 화면에서 보여 주는 큰 단계. 세부 상태(보완 요청·결재 대기)는 검토 중에 묶는다. */
export const REVIEW_STAGES = [
  "RECEIVED",
  "IN_REVIEW",
  "COMPLETED",
  "REJECTED",
] as const;
export type ReviewStage = (typeof REVIEW_STAGES)[number];

export const REVIEW_STAGE_LABELS: Record<ReviewStage, string> = {
  RECEIVED: "심사 접수",
  IN_REVIEW: "검토 중",
  COMPLETED: "심사 완료",
  REJECTED: "반려",
};

export function isReviewStage(value: unknown): value is ReviewStage {
  return (
    typeof value === "string" &&
    (REVIEW_STAGES as readonly string[]).includes(value)
  );
}

export function stageOf(status: ApplicationStatus): ReviewStage {
  switch (status) {
    case "RECEIVED":
      return "RECEIVED";
    case "APPROVED":
      return "COMPLETED";
    case "REJECTED":
      return "REJECTED";
    default:
      return "IN_REVIEW";
  }
}

export const PATENT_COMMERCIALIZATION_CATEGORY = "특허/IP 사업화";

export const PROJECT_CATEGORIES = [
  PATENT_COMMERCIALIZATION_CATEGORY,
  "신제품 양산",
  "콘텐츠 제작",
] as const;

/** 상태 변경 가능 여부 */
export const OPEN_STATUSES: ApplicationStatus[] = [
  "REVIEW",
  "SUPPLEMENT",
  "PENDING_APPROVAL",
];
