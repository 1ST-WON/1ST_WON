/** 처리 상태: 환불 대기가 남아 있으면 진행, 환불까지 끝났으면 납입·환불 완료, 환불 대상이 없으면 납입 완료 */
export const PR_STATUSES = ["PROCESSING", "REFUNDED", "PAID"] as const;
export type PrStatus = (typeof PR_STATUSES)[number];

export const PR_STATUS_LABELS: Record<PrStatus, string> = {
  PROCESSING: "납입·환불 진행",
  REFUNDED: "납입·환불 완료",
  PAID: "납입 완료",
};

export function isPrStatus(value: unknown): value is PrStatus {
  return (
    typeof value === "string" &&
    (PR_STATUSES as readonly string[]).includes(value)
  );
}

/** 처리 구분: 환불 대상이 없으면 납입, 있으면 납입·환불 */
export const PR_KINDS = ["PAYMENT", "PAYMENT_REFUND"] as const;
export type PrKind = (typeof PR_KINDS)[number];

export const PR_KIND_LABELS: Record<PrKind, string> = {
  PAYMENT: "납입",
  PAYMENT_REFUND: "납입·환불",
};

export function isPrKind(value: unknown): value is PrKind {
  return (
    typeof value === "string" && (PR_KINDS as readonly string[]).includes(value)
  );
}

export interface PrQuery {
  productNo?: string;
  title?: string;
  company?: string;
  status?: PrStatus;
  kind?: PrKind;
  from?: string;
  to?: string;
  page: number;
  size: number;
}

export type { ActionResult } from "@/features/applications/types";
