import { createStatusMapper } from "@/shared/api/status";
import type { PayStatus } from "./types";

/** FUNDING_PAYOUT (03_STATUS_CODE) */
export type ApiFundingPayoutStatus =
  "PENDING" | "PROCESSING" | "PAID" | "FAILED";

/** 웹 지급 상태 + 명세에만 있는 실패 */
export type PayWebStatus = PayStatus | "FAILED";

/**
 * 웹의 READY(지급 준비)는 아직 지급 기록이 없는 웹 전용 상태다. 백엔드는 지급을 요청(SEC-022)한 뒤에만 기록을 만든다.
 * PENDING은 "지급 대기", PROCESSING은 "지급 처리 중"이다. FAILED는 연동 전에 화면에 보여 줄 표시를 추가해야 한다.
 */
export const fundingPayoutStatus = createStatusMapper<
  ApiFundingPayoutStatus,
  PayWebStatus
>("조달금 지급", {
  PENDING: "PLANNED",
  PROCESSING: "EXECUTING",
  PAID: "PAID",
  FAILED: "FAILED",
});
