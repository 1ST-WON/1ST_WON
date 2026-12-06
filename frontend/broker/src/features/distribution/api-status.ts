import { createStatusMapper } from "@/shared/api/status";
import type { PayItemStatus, ReportStatus, RoundStatus } from "./types";

/** DISTRIBUTION_ROUND (03_STATUS_CODE) */
export type ApiDistributionRoundStatus =
  "PENDING" | "CALCULATED" | "CONFIRMED" | "PAYING" | "COMPLETED" | "ON_HOLD";

/** 웹 분배 목록에는 없는 상태: 산정 전(계산 중). */
export type RoundWebStatus = RoundStatus | "CALCULATING";

/**
 * - PENDING(산정 중)은 사업 실적 화면에서만 보이는 "계산 중"이다. 분배금 지급 목록에는 나오지 않는다.
 * - CONFIRMED는 지급 요청 ID가 없으면 "지급 요청 대기", 있으면 "지급 요청 접수"로 웹이 나눠 표시한다.
 * - PAYING(지급 중)은 시연에서 지급을 한 번에 반영하므로 CONFIRMED로 본다.
 */
export const distributionRoundStatus = createStatusMapper<
  ApiDistributionRoundStatus,
  RoundWebStatus
>("분배 회차", {
  PENDING: "CALCULATING",
  CALCULATED: "CALCULATED",
  CONFIRMED: "CONFIRMED",
  PAYING: "CONFIRMED",
  COMPLETED: "COMPLETED",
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
  APPROVED: "APPROVED",
  REJECTED: "REJECTED",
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
