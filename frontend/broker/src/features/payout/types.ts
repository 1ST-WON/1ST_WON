import type { HistoryEntry } from "@/features/applications/types";

/** 지급 상태: 발행 확정 후 지급 준비 → 계획 등록(지급 대기) → 지급 처리 중 → 지급 완료 */
export const PAY_STATUSES = ["READY", "PLANNED", "EXECUTING", "PAID"] as const;
export type PayStatus = (typeof PAY_STATUSES)[number];

export const PAY_STATUS_LABELS: Record<PayStatus, string> = {
  READY: "지급 준비",
  PLANNED: "지급 대기",
  EXECUTING: "지급 처리 중",
  PAID: "지급 완료",
};

export function isPayStatus(value: unknown): value is PayStatus {
  return (
    typeof value === "string" &&
    (PAY_STATUSES as readonly string[]).includes(value)
  );
}

/** 12/2 시연 정책: 발행 주선 수수료 2%를 확정 조달금액에서 차감해 지급한다. */
export const ISSUANCE_FEE_PERCENT = 2;

export interface Payout {
  applicationId: string;
  productNo: string;
  status: PayStatus;
  /** 발행이 확정된 일시. 지급 가능 시점의 기준 */
  issuanceConfirmedAt: string;
  /** 최종 발행 좌수 */
  units: string;
  planDate?: string;
  account?: string;
  memo: string;
  plannedAt?: string;
  requestedAt?: string;
  completedAt?: string;
  transferId?: string;
  history: HistoryEntry[];
}

export interface PayQuery {
  productNo?: string;
  title?: string;
  company?: string;
  status?: PayStatus;
  from?: string;
  to?: string;
  page: number;
  size: number;
}

export const MEMO_MAX = 200;

export type { ActionResult } from "@/features/applications/types";
