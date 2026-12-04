import { createStatusMapper } from "@/shared/api/status";
import type {
  PayItemStatus,
  PayoutStatus,
  ReportStatus,
  RoundStatus,
} from "./types";

/** DISTRIBUTION_ROUND (03_STATUS_CODE) */
export type ApiDistributionRoundStatus =
  "PENDING" | "CALCULATED" | "CONFIRMED" | "PAYING" | "COMPLETED" | "ON_HOLD";

/** 웹 분배 목록에는 없는 상태: 확정 전(산정 중)과 지급 보류. */
export type RoundWebStatus = RoundStatus | "CALCULATING" | "ON_HOLD";

/**
 * - PENDING·CALCULATED(확정 전)는 웹의 사업 실적 화면에서 다루는 "산정 중"이다. 분배금 지급 목록에는 나오지 않는다.
 * - PAYING(지급 중)은 웹의 "지급 진행"이다. COMPLETED는 "지급 완료"다.
 * - ON_HOLD(지급 실패 등으로 보류)는 웹에 보여 줄 상태가 아직 없다. 연동 전에 분배금 지급 화면에 보류 표시를 추가해야 한다.
 */
export const distributionRoundStatus = createStatusMapper<
  ApiDistributionRoundStatus,
  RoundWebStatus
>("분배 회차", {
  PENDING: "CALCULATING",
  CALCULATED: "CALCULATING",
  CONFIRMED: "CONFIRMED",
  PAYING: "PAYMENT_PENDING",
  COMPLETED: "PAID",
  ON_HOLD: "ON_HOLD",
});

/** DISTRIBUTION_LINE (03_STATUS_CODE). ZERO_AMOUNT(0원 지급 대상)는 지급 완료로 센다. */
export type ApiDistributionLineStatus =
  "PENDING" | "PAID" | "ZERO_AMOUNT" | "FAILED";
export type LineWebStatus = "PENDING" | "PAID" | "FAILED";

export const distributionLineStatus = createStatusMapper<
  ApiDistributionLineStatus,
  LineWebStatus
>("분배 지급 라인", {
  PENDING: "PENDING",
  PAID: "PAID",
  ZERO_AMOUNT: "PAID",
  FAILED: "FAILED",
});

/** PERFORMANCE_REPORT (03_STATUS_CODE) */
export type ApiPerformanceReportStatus =
  "SUBMITTED" | "UNDER_REVIEW" | "APPROVED" | "REJECTED";

export const performanceReportStatus = createStatusMapper<
  ApiPerformanceReportStatus,
  ReportStatus
>("사업 실적", {
  SUBMITTED: "SUBMITTED",
  UNDER_REVIEW: "REVIEWING",
  APPROVED: "CONFIRMED",
  REJECTED: "REJECTED",
});

/** PAYOUT_REQUEST (03_STATUS_CODE) */
export type ApiPayoutRequestStatus =
  "REQUESTED" | "PROCESSING" | "COMPLETED" | "FAILED";

/**
 * 지급 요청. 웹의 NONE(요청 전)과 PARTIAL(부분 완료)은 웹이 라인별 지급 결과에서 계산하는 값이라 백엔드는 주지 않는다.
 * REQUESTED·PROCESSING은 아직 끝나지 않았으므로 "대기"로 본다.
 */
export const payoutRequestStatus = createStatusMapper<
  ApiPayoutRequestStatus,
  PayoutStatus
>("지급 요청", {
  REQUESTED: "WAITING",
  PROCESSING: "WAITING",
  COMPLETED: "DONE",
  FAILED: "FAILED",
});

/** DISTRIBUTION_PAYMENT (03_STATUS_CODE) */
export type ApiDistributionPaymentStatus =
  "PENDING" | "PROCESSING" | "PAID" | "FAILED";

export const distributionPaymentStatus = createStatusMapper<
  ApiDistributionPaymentStatus,
  PayItemStatus
>("분배 지급", {
  PENDING: "PENDING",
  PROCESSING: "PENDING",
  PAID: "PAID",
  FAILED: "FAILED",
});
