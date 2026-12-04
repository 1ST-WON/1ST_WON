import { createStatusMapper } from "@/shared/api/status";
import type { RequestStatus } from "./types";

/** ISSUANCE_APPLICATION (03_STATUS_CODE) */
export type ApiIssuanceApplicationStatus =
  "SUBMITTED" | "UNDER_REVIEW" | "APPROVED" | "REJECTED";

/**
 * 발행 신청: 제출(SUBMITTED)은 "접수 대기", 증권사가 받아 검토 중(UNDER_REVIEW)은 "접수 완료",
 * 승인(APPROVED)은 "계약 단계 이동"으로 본다.
 */
export const issuanceApplicationStatus = createStatusMapper<
  ApiIssuanceApplicationStatus,
  RequestStatus
>("발행 신청", {
  SUBMITTED: "WAITING",
  UNDER_REVIEW: "RECEIVED",
  APPROVED: "CONTRACT",
  REJECTED: "REJECTED",
});
