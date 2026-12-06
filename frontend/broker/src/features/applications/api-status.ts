import { createStatusMapper } from "@/shared/api/status";
import type { ApplicationStatus } from "./types";

/** PROJECT_REVIEW (03_STATUS_CODE) */
export type ApiReviewStatus =
  "RECEIVED" | "SUPPLEMENT_REQUIRED" | "APPROVED" | "REJECTED";

export const reviewStatus = createStatusMapper<
  ApiReviewStatus,
  ApplicationStatus
>("사업 심사", {
  RECEIVED: "RECEIVED",
  SUPPLEMENT_REQUIRED: "SUPPLEMENT",
  APPROVED: "APPROVED",
  REJECTED: "REJECTED",
});

export const REVIEW_LIST_STATUS: Record<ApplicationStatus, ApiReviewStatus> = {
  RECEIVED: "RECEIVED",
  SUPPLEMENT: "SUPPLEMENT_REQUIRED",
  APPROVED: "APPROVED",
  REJECTED: "REJECTED",
};
