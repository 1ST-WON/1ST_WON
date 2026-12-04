// 청약 현황 및 마감 관리 조회·처리. 청약 접수와 마감 확정은 기존 청약 저장소의 규칙을 그대로 쓴다.
import { confirmedProductNos, draftOf } from "@/features/offering-terms/store";
import { publicationPhase } from "@/features/offerings/store";
import {
  SubscriptionRuleError,
  aggregateByInvestor,
  confirmClosing,
  listListings,
  subscriptionStats,
  type Listing,
} from "@/features/subscriptions/store";
import { kstDateKey } from "@/shared/lib/datetime";
import { STAGES, type StatusQuery, type SubscriptionStage } from "./types";

export { SubscriptionRuleError };

export interface StatusRow {
  productNo: string;
  listing: Listing;
  stage: SubscriptionStage;
  /** 모집 좌수 대비 누적 청약 좌수 비율(%). 소수 첫째 자리까지 */
  achievementPercent: number;
  totalUnits: string;
  totalDepositWon: string;
  investorCount: number;
  subscriptionCount: number;
  /** 마감 일시가 지났지만 아직 마감 처리를 하지 않았는지 */
  closingPending: boolean;
}

function percentOf(totalUnits: string, units: string): number {
  if (BigInt(units) === BigInt(0)) return 0;
  // 소수 첫째 자리까지: (좌수 × 1000 ÷ 모집 좌수) / 10
  return Number((BigInt(totalUnits) * BigInt(1000)) / BigInt(units)) / 10;
}

function rowOf(
  productNo: string,
  listing: Listing,
  nowIso: string,
): StatusRow | null {
  const phase = publicationPhase(listing.offering.record, nowIso);
  if (phase === "NOT_SCHEDULED") return null;
  const stats = subscriptionStats(listing);
  return {
    productNo,
    listing,
    stage: phase,
    achievementPercent: percentOf(stats.totalUnits, stats.units),
    totalUnits: stats.totalUnits,
    totalDepositWon: stats.totalDepositWon,
    investorCount: stats.investorCount,
    subscriptionCount: stats.subscriptionCount,
    closingPending: phase === "CLOSED" && !listing.book.closing,
  };
}

/** 공개가 완료(예약)된 상품만 대상이다. 상품번호는 발행·공모 조건 관리와 같다. */
function allRows(nowIso: string): StatusRow[] {
  const productNos = confirmedProductNos();
  return listListings()
    .flatMap((listing): StatusRow[] => {
      const productNo = productNos.get(listing.offering.product.application.id);
      const row = productNo ? rowOf(productNo, listing, nowIso) : null;
      return row ? [row] : [];
    })
    .sort((a, b) => b.productNo.localeCompare(a.productNo));
}

/** 청약 마감 일시가 지난 상품 전체. 배정 관리가 배정 대상으로 읽는다. */
export function listClosedRows(nowIso: string): StatusRow[] {
  return allRows(nowIso).filter((row) => row.stage === "CLOSED");
}

function includes(haystack: string, needle?: string) {
  const text = needle?.trim().toLowerCase();
  return !text || haystack.toLowerCase().includes(text);
}

type StatusFilter = Omit<StatusQuery, "stage" | "page" | "size">;

function matches(row: StatusRow, filter: StatusFilter) {
  const { application } = row.listing.offering.product;
  if (!includes(row.productNo, filter.productNo)) return false;
  if (!includes(application.project.title, filter.title)) return false;
  if (!includes(application.company.name, filter.company)) return false;
  const publication = row.listing.offering.record.publication;
  if ((filter.from || filter.to) && !publication) return false;
  if (publication) {
    const openDate = kstDateKey(publication.openAt);
    if (filter.from && openDate < filter.from) return false;
    if (filter.to && openDate > filter.to) return false;
  }
  return true;
}

export function searchStatus(
  query: StatusQuery,
  nowIso: string,
): { items: StatusRow[]; totalCount: number } {
  const filtered = allRows(nowIso)
    .filter((row) => matches(row, query))
    .filter((row) => !query.stage || row.stage === query.stage);
  const start = (query.page - 1) * query.size;
  return {
    items: filtered.slice(start, start + query.size),
    totalCount: filtered.length,
  };
}

export function countByStage(
  filter: StatusFilter,
  nowIso: string,
): Record<SubscriptionStage | "ALL", number> {
  const counts = Object.fromEntries(
    [...STAGES, "ALL"].map((key) => [key, 0]),
  ) as Record<SubscriptionStage | "ALL", number>;
  for (const row of allRows(nowIso)) {
    if (!matches(row, filter)) continue;
    counts[row.stage] += 1;
    counts.ALL += 1;
  }
  return counts;
}

export function getStatusRow(
  productNo: string,
  nowIso: string,
): StatusRow | null {
  return allRows(nowIso).find((row) => row.productNo === productNo) ?? null;
}

/** 투자자별 청약 합계. 접수 시각이 이른 순이다. 이름은 마스킹된 값만 있다. */
export function investorRows(listing: Listing): Array<{
  investorId: string;
  investorName: string;
  units: string;
  depositWon: string;
  firstAt: string;
}> {
  return [...aggregateByInvestor(listing.book.subscriptions).entries()]
    .map(([investorId, value]) => ({
      investorId,
      investorName: value.investorName,
      units: value.units.toString(),
      depositWon: value.deposit.toString(),
      firstAt: value.first,
    }))
    .sort((a, b) => a.firstAt.localeCompare(b.firstAt));
}

/** 확정한 조건의 배정 예정일·납입 예정일 */
export function scheduleOf(applicationId: string): {
  allocationDate: string;
  paymentDate: string;
} {
  const draft = draftOf(applicationId);
  return {
    allocationDate: draft?.allocationDate ?? "",
    paymentDate: draft?.paymentDate ?? "",
  };
}

/** 청약 마감 처리. 청약 마감 일시가 지난 상품만 처리할 수 있다. */
export function closeSubscription(
  productNo: string,
  actor: string,
  nowIso: string,
) {
  const row = getStatusRow(productNo, nowIso);
  if (!row)
    throw new SubscriptionRuleError("SUB-404", "청약 대상 상품이 아닙니다.");
  confirmClosing(row.listing.offering.product.application.id, actor, nowIso);
}
