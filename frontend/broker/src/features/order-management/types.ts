import type { HistoryEntry } from "@/features/applications/types";

export type Side = "BUY" | "SELL";
export const SIDES: Side[] = ["BUY", "SELL"];
export const SIDE_LABELS: Record<Side, string> = { BUY: "매수", SELL: "매도" };

export function isSide(value: unknown): value is Side {
  return value === "BUY" || value === "SELL";
}

/** 주문 상태는 체결·취소 수량에서 계산한다. */
export const ORDER_STATUSES = [
  "RECEIVED",
  "PARTIAL",
  "FILLED",
  "CANCEL_PENDING",
  "CANCELLED",
  "REJECTED",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  RECEIVED: "주문 접수",
  PARTIAL: "부분 체결",
  FILLED: "체결 완료",
  CANCEL_PENDING: "취소 진행",
  CANCELLED: "취소 완료",
  REJECTED: "주문 거절",
};

export function isOrderStatus(value: unknown): value is OrderStatus {
  return (
    typeof value === "string" &&
    (ORDER_STATUSES as readonly string[]).includes(value)
  );
}

/** 거래소에서 받은 체결 한 건 */
export interface Fill {
  /** 체결 ID. 거래소 체결이면 매수·매도 주문 양쪽에 같은 ID로 기록된다. */
  id: string;
  /** 같은 체결의 상대 주문번호(매수·매도 체결을 함께 받은 경우) */
  counterOrderId?: string;
  units: string;
  priceWon: string;
  at: string;
}

export interface Order {
  id: string;
  listingCode: string;
  applicationId: string;
  side: Side;
  units: string;
  priceWon: string;
  /** 투자자 고객계좌(고객계좌부의 계좌번호) */
  accountNo: string;
  investorName: string;
  orderedAt: string;
  fills: Fill[];
  cancelledUnits: string;
  history: HistoryEntry[];
}

export interface OrderQuery {
  orderNo?: string;
  code?: string;
  title?: string;
  side?: Side;
  status?: OrderStatus;
  from?: string;
  to?: string;
  page: number;
  size: number;
}

export type { ActionResult } from "@/features/applications/types";
