// 납입·환불 관리 조회·처리. 배정이 확정된 상품만 대상이며, 환불은 청약 저장소의 규칙(이중 환불 없음)을 그대로 쓴다.
import { listClosedRows } from "@/features/subscription-status/store";
import {
  SubscriptionRuleError,
  processRefunds,
  type Listing,
} from "@/features/subscriptions/store";
import type {
  AllocationResult,
  InvestorAllocation,
} from "@/features/subscriptions/types";
import { kstDateKey } from "@/shared/lib/datetime";
import { PR_STATUSES, type PrKind, type PrQuery, type PrStatus } from "./types";

export { SubscriptionRuleError };

export interface Totals {
  depositWon: string;
  paymentWon: string;
  refundWon: string;
  refundPending: number;
  refundCompleted: number;
}

export interface PrRow {
  productNo: string;
  listing: Listing;
  allocation: AllocationResult;
  status: PrStatus;
  kind: PrKind;
  totals: Totals;
}

function totalsOf(rows: InvestorAllocation[]): Totals {
  let deposit = BigInt(0);
  let payment = BigInt(0);
  let refund = BigInt(0);
  let pending = 0;
  let completed = 0;
  for (const row of rows) {
    deposit += BigInt(row.depositWon);
    payment += BigInt(row.paymentWon);
    refund += BigInt(row.refundWon);
    if (row.refundStatus === "PENDING") pending += 1;
    if (row.refundStatus === "COMPLETED") completed += 1;
  }
  return {
    depositWon: deposit.toString(),
    paymentWon: payment.toString(),
    refundWon: refund.toString(),
    refundPending: pending,
    refundCompleted: completed,
  };
}

/** 배정이 확정된 상품만 납입·환불 대상이다. 상품번호는 발행·공모 조건 관리와 같다. */
function allRows(nowIso: string): PrRow[] {
  return listClosedRows(nowIso).flatMap((status): PrRow[] => {
    const allocation = status.listing.book.allocation;
    if (!allocation?.confirmedAt) return [];
    const totals = totalsOf(allocation.rows);
    const hasRefund = BigInt(totals.refundWon) > BigInt(0);
    return [
      {
        productNo: status.productNo,
        listing: status.listing,
        allocation,
        totals,
        kind: hasRefund ? "PAYMENT_REFUND" : "PAYMENT",
        status: !hasRefund
          ? "PAID"
          : totals.refundPending > 0
            ? "PROCESSING"
            : "REFUNDED",
      },
    ];
  });
}

function includes(haystack: string, needle?: string) {
  const text = needle?.trim().toLowerCase();
  return !text || haystack.toLowerCase().includes(text);
}

function matches(row: PrRow, filter: PrQuery) {
  const { application } = row.listing.offering.product;
  if (!includes(row.productNo, filter.productNo)) return false;
  if (!includes(application.project.title, filter.title)) return false;
  if (!includes(application.company.name, filter.company)) return false;
  if (filter.status && row.status !== filter.status) return false;
  if (filter.kind && row.kind !== filter.kind) return false;
  const date = kstDateKey(row.allocation.confirmedAt ?? "");
  if (filter.from && date < filter.from) return false;
  if (filter.to && date > filter.to) return false;
  return true;
}

export function searchPayments(
  query: PrQuery,
  nowIso: string,
): { items: PrRow[]; totalCount: number } {
  const filtered = allRows(nowIso)
    .filter((row) => matches(row, query))
    .sort((a, b) => b.productNo.localeCompare(a.productNo));
  const start = (query.page - 1) * query.size;
  return {
    items: filtered.slice(start, start + query.size),
    totalCount: filtered.length,
  };
}

export function getPaymentRow(productNo: string, nowIso: string): PrRow | null {
  return allRows(nowIso).find((row) => row.productNo === productNo) ?? null;
}

export { PR_STATUSES };

/** 환불 처리: 환불 대기 건을 한꺼번에 환불 완료로 바꾼다. 이미 환불한 건은 다시 처리하지 않는다. */
export function completeProcessing(
  productNo: string,
  actor: string,
  nowIso: string,
) {
  const row = getPaymentRow(productNo, nowIso);
  if (!row) {
    throw new SubscriptionRuleError(
      "PAY-404",
      "납입·환불 대상 상품이 아닙니다. 배정이 확정된 상품만 처리할 수 있습니다.",
    );
  }
  processRefunds(row.listing.offering.product.application.id, actor);
}
