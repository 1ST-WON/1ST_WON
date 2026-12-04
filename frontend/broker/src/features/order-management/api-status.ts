import { createStatusMapper } from "@/shared/api/status";
import type { OrderStatus } from "./types";

/** TRADE_ORDER (03_STATUS_CODE) */
export type ApiOrderStatus =
  | "RECEIVED"
  | "ROUTING"
  | "OPEN"
  | "PARTIALLY_FILLED"
  | "FILLED"
  | "CANCEL_PENDING"
  | "CANCELLED"
  | "REJECTED";

/**
 * ROUTING(거래소로 전달 중)과 OPEN(거래소 접수, 미체결)은 직원 화면에서 구분할 필요가 없어
 * 둘 다 "주문 접수"로 묶는다.
 */
export const orderStatus = createStatusMapper<ApiOrderStatus, OrderStatus>(
  "주문",
  {
    RECEIVED: "RECEIVED",
    ROUTING: "RECEIVED",
    OPEN: "RECEIVED",
    PARTIALLY_FILLED: "PARTIAL",
    FILLED: "FILLED",
    CANCEL_PENDING: "CANCEL_PENDING",
    CANCELLED: "CANCELLED",
    REJECTED: "REJECTED",
  },
);
