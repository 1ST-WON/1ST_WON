import { createStatusMapper } from "@/shared/api/status";
import type { RefundStatus } from "./types";

/** SUBSCRIPTION (03_STATUS_CODE) */
export type ApiSubscriptionStatus =
  | "RECEIVED"
  | "VALID"
  | "INVALID"
  | "ALLOCATED"
  | "NOT_ALLOCATED"
  | "COMPLETED"
  | "CANCELLED";

/**
 * 웹은 청약 건마다 상태를 두지 않고 마감·배정 단계의 집계로 보여 준다. 청약 건 목록 화면이 생길 때 쓸 표시 상태다.
 * 이름은 명세와 같게 두고 화면 문구만 붙인다(`SUBSCRIPTION_LABELS`).
 */
export type SubscriptionWebStatus = ApiSubscriptionStatus;

export const SUBSCRIPTION_LABELS: Record<SubscriptionWebStatus, string> = {
  RECEIVED: "접수",
  VALID: "유효",
  INVALID: "무효",
  ALLOCATED: "배정",
  NOT_ALLOCATED: "미배정",
  COMPLETED: "완료",
  CANCELLED: "취소",
};

export const subscriptionStatus = createStatusMapper<
  ApiSubscriptionStatus,
  SubscriptionWebStatus
>("청약", {
  RECEIVED: "RECEIVED",
  VALID: "VALID",
  INVALID: "INVALID",
  ALLOCATED: "ALLOCATED",
  NOT_ALLOCATED: "NOT_ALLOCATED",
  COMPLETED: "COMPLETED",
  CANCELLED: "CANCELLED",
});

/** SUBSCRIPTION_PAYMENT (03_STATUS_CODE) */
export type ApiSubscriptionPaymentStatus =
  | "PENDING"
  | "RESERVED"
  | "PAID"
  | "REFUNDED"
  | "PARTIALLY_REFUNDED"
  | "FAILED";

/** 웹 투자자별 환불 상태 + 명세에만 있는 실패 */
export type SubscriptionPaymentWebStatus = RefundStatus | "FAILED";

/**
 * 웹은 투자자 행에 환불 상태만 둔다(NONE·PENDING·COMPLETED). 납입 자체의 진행(PENDING·RESERVED·PAID)은
 * 환불이 없으므로 NONE이고, 부분 환불·전액 환불은 환불이 끝난 COMPLETED다.
 * FAILED는 웹에 대응하는 표시가 없어 그대로 둔다. 연동 전에 화면에 미납·납입 실패 표시를 추가해야 한다.
 * 환불이 아직 진행 중인 PENDING은 명세에 환불 진행 상태가 따로 없어 이 표로는 나오지 않는다(환불 요청 응답으로 판단한다).
 */
export const subscriptionPaymentStatus = createStatusMapper<
  ApiSubscriptionPaymentStatus,
  SubscriptionPaymentWebStatus
>("청약 납입", {
  PENDING: "NONE",
  RESERVED: "NONE",
  PAID: "NONE",
  REFUNDED: "COMPLETED",
  PARTIALLY_REFUNDED: "COMPLETED",
  FAILED: "FAILED",
});
