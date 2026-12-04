import { createStatusMapper } from "@/shared/api/status";
import type { PublicationPhase } from "./types";
import type { FilingStatus } from "./types";

/** OFFERING (03_STATUS_CODE) */
export type ApiOfferingStatus =
  | "DRAFT"
  | "FILING_PENDING"
  | "FILING_APPROVED"
  | "PUBLISHED"
  | "OPEN"
  | "CLOSED"
  | "ALLOCATED"
  | "PAYMENT_CONFIRMED"
  | "COMPLETED"
  | "CANCELLED";

/**
 * 공모 공개 단계(공모상품 공개 관리·청약 화면용).
 * - 신고 전후(DRAFT·FILING_PENDING·FILING_APPROVED)는 아직 공개 전이므로 "공개 대기"다.
 * - 마감 이후(CLOSED·ALLOCATED·PAYMENT_CONFIRMED·COMPLETED)는 모두 "청약 마감"이다. 배정·납입 단계는 각자의 화면이 따로 본다.
 * - CANCELLED(모집 취소)는 웹에 대응하는 공개 단계가 없어 "청약 마감"으로 둔다. 취소를 따로 보여 줄지는 팀과 정한다.
 */
export const offeringPhase = createStatusMapper<
  ApiOfferingStatus,
  PublicationPhase
>("공모 공개", {
  DRAFT: "NOT_SCHEDULED",
  FILING_PENDING: "NOT_SCHEDULED",
  FILING_APPROVED: "NOT_SCHEDULED",
  PUBLISHED: "SCHEDULED",
  OPEN: "OPEN",
  CLOSED: "CLOSED",
  ALLOCATED: "CLOSED",
  PAYMENT_CONFIRMED: "CLOSED",
  COMPLETED: "CLOSED",
  CANCELLED: "CLOSED",
});

/** 웹 증권신고 화면에서 쓰는 상태 + 명세에만 있는 취소 */
export type OfferingFilingWebStatus = FilingStatus | "CANCELLED";

/**
 * 증권신고 상태. 명세에는 신고 중(FILING_PENDING)과 승인(FILING_APPROVED)만 있다.
 * 웹의 CORRECTION_REQUESTED(정정 요구)와 ACCEPTED(수리)는 명세에 없는 웹 전용 단계다. 백엔드는 주지 않는다.
 * 신고 반려는 DRAFT 복귀 또는 취소로 정해질 예정(03 문서에 미확정으로 적혀 있음).
 * 승인 이후의 모든 단계(공개·청약·완료)는 신고가 효력을 갖춘 EFFECTIVE로 본다.
 */
export const offeringFilingStatus = createStatusMapper<
  ApiOfferingStatus,
  OfferingFilingWebStatus
>("증권신고", {
  DRAFT: "DRAFT",
  FILING_PENDING: "SUBMITTED",
  FILING_APPROVED: "EFFECTIVE",
  PUBLISHED: "EFFECTIVE",
  OPEN: "EFFECTIVE",
  CLOSED: "EFFECTIVE",
  ALLOCATED: "EFFECTIVE",
  PAYMENT_CONFIRMED: "EFFECTIVE",
  COMPLETED: "EFFECTIVE",
  CANCELLED: "CANCELLED",
});
