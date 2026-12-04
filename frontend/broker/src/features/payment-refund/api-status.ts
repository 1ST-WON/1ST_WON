import { createStatusMapper } from "@/shared/api/status";
import type { PrStatus } from "./types";

/** PAYMENT_RECONCILIATION_RUN (03_STATUS_CODE) */
export type ApiPaymentRunStatus =
  "PENDING" | "PROCESSING" | "CONFIRMED" | "FAILED";

/** 납입 정산 실행의 진행 단계. 웹 표시는 이 값에 환불 여부를 더해 정한다(`prStatusOf`). */
export const paymentRunStatus = createStatusMapper<
  ApiPaymentRunStatus,
  "RUNNING" | "CONFIRMED" | "FAILED"
>("납입 정산", {
  PENDING: "RUNNING",
  PROCESSING: "RUNNING",
  CONFIRMED: "CONFIRMED",
  FAILED: "FAILED",
});

/**
 * 웹의 납입·환불 상태. 정산이 끝나지 않았으면 "납입·환불 진행",
 * 확정됐으면 환불액(SEC-057의 refundedAmount)이 있으면 "납입·환불 완료", 없으면 "납입 완료"다.
 * FAILED는 웹에 대응하는 상태가 없어 "납입·환불 진행"으로 두고, 연동 전에 실패 표시를 추가해야 한다.
 */
export function prStatusOf(
  runStatus: string,
  refundedAmount: string,
): PrStatus {
  const run = paymentRunStatus.fromApi(runStatus);
  if (run !== "CONFIRMED") return "PROCESSING";
  return BigInt(refundedAmount) > BigInt(0) ? "REFUNDED" : "PAID";
}
