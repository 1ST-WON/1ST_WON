/** 배정 상태: 마감 처리 후 배정 전 → 배정 계산 완료(확정 전) → 배정 완료(확정) */
export const ALLOC_STATUSES = ["READY", "COMPUTED", "DONE"] as const;
export type AllocStatus = (typeof ALLOC_STATUSES)[number];

export const ALLOC_STATUS_LABELS: Record<AllocStatus, string> = {
  READY: "배정 준비",
  COMPUTED: "배정 계산 완료",
  DONE: "배정 완료",
};

export function isAllocStatus(value: unknown): value is AllocStatus {
  return (
    typeof value === "string" &&
    (ALLOC_STATUSES as readonly string[]).includes(value)
  );
}

/** 청약 상태: 청약 마감 처리를 마쳤는지 */
export const SUBSCRIPTION_DONE = "DONE";
export const SUBSCRIPTION_WAITING = "WAITING";
export type SubscriptionState =
  typeof SUBSCRIPTION_DONE | typeof SUBSCRIPTION_WAITING;

export const SUBSCRIPTION_LABELS: Record<SubscriptionState, string> = {
  DONE: "청약 완료",
  WAITING: "마감 처리 대기",
};

export function isSubscriptionState(
  value: unknown,
): value is SubscriptionState {
  return value === SUBSCRIPTION_DONE || value === SUBSCRIPTION_WAITING;
}

export interface AllocQuery {
  productNo?: string;
  title?: string;
  company?: string;
  subscription?: SubscriptionState;
  status?: AllocStatus;
  from?: string;
  to?: string;
  page: number;
  size: number;
}

export interface ReviewCheck {
  id: string;
  label: string;
  ok: boolean;
  detail: string;
}

export type { ActionResult } from "@/features/applications/types";
