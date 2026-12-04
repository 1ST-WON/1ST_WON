// 배정 관리 조회·처리. 배정 계산(균등배정)과 확정은 청약 저장소의 규칙을 그대로 쓴다.
import { confirmedProductNos } from "@/features/offering-terms/store";
import {
  listClosedRows,
  type StatusRow,
} from "@/features/subscription-status/store";
import {
  SubscriptionRuleError,
  confirmAllocation,
  runAllocation,
  type Listing,
} from "@/features/subscriptions/store";
import { competitionRate } from "@/features/subscriptions/allocation";
import { kstDateKey } from "@/shared/lib/datetime";
import { formatUnits, formatWon } from "@/shared/lib/money";
import {
  ALLOC_STATUSES,
  SUBSCRIPTION_DONE,
  SUBSCRIPTION_WAITING,
  type AllocQuery,
  type AllocStatus,
  type ReviewCheck,
  type SubscriptionState,
} from "./types";

export { SubscriptionRuleError };

export interface AllocRow {
  productNo: string;
  listing: Listing;
  subscription: SubscriptionState;
  status: AllocStatus;
  /** 모집 좌수 대비 신청 좌수 비율(%) */
  rate: number;
  requestedUnits: string;
  units: string;
}

function toRow(status: StatusRow): AllocRow {
  const { listing } = status;
  const terms = listing.offering.product.settings.terms;
  const allocation = listing.book.allocation;
  return {
    productNo: status.productNo,
    listing,
    subscription: listing.book.closing
      ? SUBSCRIPTION_DONE
      : SUBSCRIPTION_WAITING,
    status: allocation?.confirmedAt
      ? "DONE"
      : allocation
        ? "COMPUTED"
        : "READY",
    rate: status.achievementPercent,
    requestedUnits: status.totalUnits,
    units: terms?.units ?? "0",
  };
}

/** 청약 마감 일시가 지난 상품이 배정 대상이다. 상품번호는 발행·공모 조건 관리와 같다. */
function allRows(nowIso: string): AllocRow[] {
  // 번호가 없는 상품은 조건 확정 전이라 대상이 아니다.
  const known = confirmedProductNos();
  return listClosedRows(nowIso)
    .filter((row) => known.has(row.listing.offering.product.application.id))
    .map(toRow);
}

function includes(haystack: string, needle?: string) {
  const text = needle?.trim().toLowerCase();
  return !text || haystack.toLowerCase().includes(text);
}

function matches(row: AllocRow, filter: AllocQuery) {
  const { application } = row.listing.offering.product;
  if (!includes(row.productNo, filter.productNo)) return false;
  if (!includes(application.project.title, filter.title)) return false;
  if (!includes(application.company.name, filter.company)) return false;
  if (filter.subscription && row.subscription !== filter.subscription)
    return false;
  if (filter.status && row.status !== filter.status) return false;
  const closeAt = row.listing.offering.record.publication?.closeAt;
  if ((filter.from || filter.to) && !closeAt) return false;
  if (closeAt) {
    const date = kstDateKey(closeAt);
    if (filter.from && date < filter.from) return false;
    if (filter.to && date > filter.to) return false;
  }
  return true;
}

export function searchAllocations(
  query: AllocQuery,
  nowIso: string,
): { items: AllocRow[]; totalCount: number } {
  const filtered = allRows(nowIso)
    .filter((row) => matches(row, query))
    .sort((a, b) => b.productNo.localeCompare(a.productNo));
  const start = (query.page - 1) * query.size;
  return {
    items: filtered.slice(start, start + query.size),
    totalCount: filtered.length,
  };
}

export function getAllocRow(
  productNo: string,
  nowIso: string,
): AllocRow | null {
  return allRows(nowIso).find((row) => row.productNo === productNo) ?? null;
}

export { ALLOC_STATUSES };

/** 모집 판정: 유효 청약 좌수가 모집 좌수 이상이면 성립, 미만이면 취소(시연 정책, 부분 발행 불가) */
export function verdictOf(row: AllocRow): { ok: boolean; label: string } {
  const established =
    BigInt(row.requestedUnits) >= BigInt(row.units) &&
    BigInt(row.units) > BigInt(0);
  const confirmed = row.status === "DONE";
  return established
    ? { ok: true, label: `공모 성립${confirmed ? " (확정)" : " (예정)"}` }
    : { ok: false, label: `모집 취소${confirmed ? " (확정)" : " (예정)"}` };
}

export function competitionOf(row: AllocRow): string {
  return BigInt(row.units) === BigInt(0)
    ? "0.00"
    : competitionRate(row.requestedUnits, row.units);
}

/** 결과 검토: 배정 결과가 규칙에 맞는지 확인한다. 배정 전에는 null. */
export function reviewChecks(row: AllocRow): ReviewCheck[] | null {
  const allocation = row.listing.book.allocation;
  if (!allocation) return null;
  const rows = allocation.rows;
  const sum = (pick: (item: (typeof rows)[number]) => string) =>
    rows.reduce((total, item) => total + BigInt(pick(item)), BigInt(0));
  const allocated = sum((item) => item.allocatedUnits);
  const deposit = sum((item) => item.depositWon);
  const payment = sum((item) => item.paymentWon);
  const refund = sum((item) => item.refundWon);
  const overAllocated = rows.filter(
    (item) => BigInt(item.allocatedUnits) > BigInt(item.requestedUnits),
  ).length;
  const verdict = verdictOf(row);
  const failed = allocation.outcome === "FAILED";
  const units = BigInt(row.units);

  return [
    {
      id: "sum",
      label: "배정 합계 = 발행 좌수",
      ok: allocated === BigInt(allocation.issuedUnits),
      detail: `배정 ${formatUnits(allocated.toString())} / 발행 ${formatUnits(allocation.issuedUnits)}`,
    },
    {
      id: "request",
      label: "신청량 초과 배정 없음",
      ok: overAllocated === 0,
      detail:
        overAllocated === 0
          ? "모든 투자자의 배정이 신청 좌수 이하"
          : `${overAllocated}명이 신청량을 넘어 배정됨`,
    },
    {
      id: "supply",
      label: "발행 좌수 ≤ 모집 좌수",
      ok: BigInt(allocation.issuedUnits) <= units,
      detail: `발행 ${formatUnits(allocation.issuedUnits)} / 모집 ${formatUnits(row.units)}`,
    },
    {
      id: "funds",
      label: "증거금 = 납입 + 환불",
      ok: deposit === payment + refund,
      detail: `증거금 ${formatWon(deposit.toString())} = 납입 ${formatWon(payment.toString())} + 환불 ${formatWon(refund.toString())}`,
    },
    {
      id: "verdict",
      label: "모집 판정 일치 (미달이면 취소·전량 환불)",
      ok: verdict.ok !== failed && (!failed || allocated === BigInt(0)),
      detail: failed
        ? `모집 취소 · 배정 ${formatUnits(allocated.toString())}`
        : `${verdict.label.replace(/ \(.*\)/, "")} · 발행 ${formatUnits(allocation.issuedUnits)}`,
    },
  ];
}

function mustGetRow(productNo: string, nowIso: string): AllocRow {
  const row = getAllocRow(productNo, nowIso);
  if (!row)
    throw new SubscriptionRuleError(
      "ALC-404",
      "배정 대상 상품이 아닙니다. 청약 마감 일시가 지난 상품만 배정할 수 있습니다.",
    );
  return row;
}

/** 배정 실행(계산). 확정 전에는 다시 계산할 수 있다. */
export function executeAllocation(
  productNo: string,
  actor: string,
  nowIso: string,
) {
  const row = mustGetRow(productNo, nowIso);
  runAllocation(row.listing.offering.product.application.id, actor);
}

/** 배정 확정. 결과 검토 항목이 모두 맞아야 한다. */
export function finalizeAllocation(
  productNo: string,
  actor: string,
  nowIso: string,
) {
  const row = mustGetRow(productNo, nowIso);
  const checks = reviewChecks(row);
  if (!checks)
    throw new SubscriptionRuleError("ALC-422", "배정을 먼저 실행해 주세요.");
  const failed = checks.filter((check) => !check.ok);
  if (failed.length > 0) {
    throw new SubscriptionRuleError(
      "ALC-423",
      `결과 검토를 통과하지 못했습니다: ${failed.map((check) => check.label).join(", ")}`,
    );
  }
  confirmAllocation(row.listing.offering.product.application.id, actor);
}
