// 발행증권·권리자 및 권리 변동 조회(읽기 전용). 확정 계좌부와 처리 중인 권리를 구분해서 계산한다.
import { getApplication } from "@/features/applications/store";
import type { Application } from "@/features/applications/types";
import { closureOf } from "@/features/business-closure/store";
import { TABS_SECURITIES } from "@/features/distribution/tabs";
import type { DistQuery } from "@/features/distribution/types";
import { allListings } from "@/features/listing-support/store";
import { CLOSURE_REASON, type Listing } from "@/features/listing-support/types";
import { shorten } from "@/features/token-issuance/chain";
import { issuanceOf } from "@/features/token-issuance/store";
import type { TokenIssuance } from "@/features/token-issuance/types";
import { burnedTotal } from "@/features/trade-settlement/balances";
import {
  allSettlementRows,
  computeRecon,
  holdersOf,
  reconRuns,
} from "@/features/trade-settlement/store";
import type { ReconVerdict } from "@/features/trade-settlement/types";
import { kstDateKey } from "@/shared/lib/datetime";
import { formatUnits } from "@/shared/lib/money";

/** 계좌관리기관. 이 포털은 우리투자증권이 관리하는 고객계좌만 조회한다. */
export const CUSTODIAN = "우리투자증권";

export type Lifecycle =
  "READY" | "TRADING" | "RESTRICTED" | "STANDBY" | "CLOSED";

export const LIFECYCLE_LABELS: Record<Lifecycle, string> = {
  READY: "거래 전",
  TRADING: "거래 중",
  RESTRICTED: "거래 제한",
  STANDBY: "종료 대기",
  CLOSED: "종료",
};

function lifecycleOf(listing: Listing): Lifecycle {
  if (listing.status === "CLOSED") return "CLOSED";
  if (listing.status === "RESTRICTED")
    return listing.restrictReason === CLOSURE_REASON ? "STANDBY" : "RESTRICTED";
  return listing.status === "TRADABLE" ? "TRADING" : "READY";
}

export interface SecurityRow {
  listing: Listing;
  application: Application;
  issuance: TokenIssuance;
  lifecycle: Lifecycle;
  issued: bigint;
  burned: bigint;
  effective: bigint;
  /** 확정 잔고가 있는 권리자 수 */
  holderCount: number;
  /** 확정 계좌 잔고 합계 */
  confirmedTotal: bigint;
  /** 온체인 유효량(대사 기준) */
  onchainTotal: bigint;
  /** 결제·권리이전이 끝나지 않은 체결의 좌수 합(처리 중인 권리) */
  inFlightUnits: bigint;
  /** 가장 최근 대사 판정. 대사 기록이 없으면 현재 상태 기준 판정을 쓴다. */
  recon: { verdict: ReconVerdict; at?: string; pending: number };
}

function toRow(listing: Listing): SecurityRow | null {
  const application = getApplication(listing.applicationId);
  const issuance = issuanceOf(listing.applicationId);
  if (!application || !issuance) return null;
  const holders = holdersOf(listing.code);
  const issued = BigInt(issuance.units);
  const burned = burnedTotal(listing.code);
  const inFlight = allSettlementRows().filter(
    (item) =>
      item.trade.listingCode === listing.code && item.status !== "SETTLED",
  );
  const latest = reconRuns(listing.code)[0];
  const current = computeRecon(listing.code);
  return {
    listing,
    application,
    issuance,
    lifecycle: lifecycleOf(listing),
    issued,
    burned,
    effective: issued - burned,
    holderCount: holders.filter((holder) => holder.units > BigInt(0)).length,
    confirmedTotal: holders.reduce(
      (sum, holder) => sum + holder.units,
      BigInt(0),
    ),
    onchainTotal: BigInt(current.totalOnchain),
    inFlightUnits: inFlight.reduce(
      (sum, item) => sum + BigInt(item.trade.units),
      BigInt(0),
    ),
    recon: {
      // 마지막 기록 이후 상태가 바뀌었다면 지금 기준의 판정을 보여 준다.
      verdict: current.verdict,
      at: latest?.at,
      pending: current.rows.filter((row) => row.verdict === "EXPLAINED").length,
    },
  };
}

function includes(haystack: string, needle?: string) {
  const text = needle?.trim().toLowerCase();
  return !text || haystack.toLowerCase().includes(text);
}

function allRows(): SecurityRow[] {
  return allListings()
    .map(toRow)
    .filter((row): row is SecurityRow => row !== null)
    .sort((a, b) => b.listing.code.localeCompare(a.listing.code));
}

type Filter = Pick<DistQuery, "title" | "company" | "from" | "to">;

function matches(row: SecurityRow, filter: Filter) {
  if (
    !includes(row.listing.name, filter.title) ||
    !includes(row.application.company.name, filter.company)
  )
    return false;
  const date = kstDateKey(row.listing.registeredAt);
  return (
    (!filter.from || date >= filter.from) && (!filter.to || date <= filter.to)
  );
}

export function searchSecurities(query: DistQuery): {
  items: SecurityRow[];
  totalCount: number;
} {
  const tab = TABS_SECURITIES.find((item) => item.key === query.tab);
  const filtered = allRows().filter(
    (row) =>
      matches(row, query) && (!tab || tab.statuses.includes(row.lifecycle)),
  );
  const start = (query.page - 1) * query.size;
  return {
    items: filtered.slice(start, start + query.size),
    totalCount: filtered.length,
  };
}

export function countSecurities(filter: Filter): Record<string, number> {
  const counts: Record<string, number> = { ALL: 0 };
  for (const tab of TABS_SECURITIES) counts[tab.key] = 0;
  for (const row of allRows()) {
    if (!matches(row, filter)) continue;
    counts.ALL += 1;
    for (const tab of TABS_SECURITIES)
      if (tab.statuses.includes(row.lifecycle)) counts[tab.key] += 1;
  }
  return counts;
}

export function getSecurityRow(code: string): SecurityRow | null {
  return allRows().find((row) => row.listing.code === code) ?? null;
}

// ── 권리자 ─────────────────────────────────────────────────

export interface HolderRow {
  accountNo: string;
  investorName: string;
  /** 확정 계좌부 잔고 */
  units: bigint;
  /** 결제·권리이전이 끝나지 않은 체결로 바뀔 좌수(매수 +, 매도 −) */
  inFlight: bigint;
}

export function holdersOfSecurity(row: SecurityRow): HolderRow[] {
  const flight = new Map<string, bigint>();
  for (const item of allSettlementRows()) {
    if (
      item.trade.listingCode !== row.listing.code ||
      item.status === "SETTLED"
    )
      continue;
    const units = BigInt(item.trade.units);
    flight.set(
      item.trade.buyOrder.accountNo,
      (flight.get(item.trade.buyOrder.accountNo) ?? BigInt(0)) + units,
    );
    flight.set(
      item.trade.sellOrder.accountNo,
      (flight.get(item.trade.sellOrder.accountNo) ?? BigInt(0)) - units,
    );
  }
  return holdersOf(row.listing.code)
    .map((holder) => ({
      ...holder,
      inFlight: flight.get(holder.accountNo) ?? BigInt(0),
    }))
    .filter(
      (holder) => holder.units > BigInt(0) || holder.inFlight !== BigInt(0),
    )
    .sort((a, b) =>
      a.units === b.units
        ? a.accountNo.localeCompare(b.accountNo)
        : a.units > b.units
          ? -1
          : 1,
    );
}

/** 보유 좌수 구간별 권리자 분포 */
export function distributionOf(
  holders: HolderRow[],
): Array<{ label: string; count: number; units: bigint }> {
  const buckets = [
    { label: "50좌 미만", min: BigInt(1), max: BigInt(49) },
    { label: "50~99좌", min: BigInt(50), max: BigInt(99) },
    { label: "100~149좌", min: BigInt(100), max: BigInt(149) },
    {
      label: "150좌 이상",
      min: BigInt(150),
      max: BigInt(Number.MAX_SAFE_INTEGER),
    },
  ];
  return buckets.map((bucket) => {
    const members = holders.filter(
      (holder) => holder.units >= bucket.min && holder.units <= bucket.max,
    );
    return {
      label: bucket.label,
      count: members.length,
      units: members.reduce((sum, holder) => sum + holder.units, BigInt(0)),
    };
  });
}

// ── 권리 변동 이력 ─────────────────────────────────────────

export interface RightsEvent {
  at: string;
  kind: "최초 등록" | "이전" | "소멸";
  units: string;
  detail: string;
  ref: string;
}

export function eventsOf(row: SecurityRow): RightsEvent[] {
  const events: RightsEvent[] = [];
  const { issuance } = row;
  events.push({
    at: issuance.confirmedAt ?? issuance.finalizedAt ?? issuance.readyAt,
    kind: "최초 등록",
    units: issuance.units,
    detail: `전자등록 ${issuance.registrationNo} · 고객계좌부 ${issuance.holders}개 계좌 최초 기재`,
    ref: issuance.operationId ?? issuance.productNo,
  });
  for (const item of allSettlementRows()) {
    if (
      item.trade.listingCode !== row.listing.code ||
      item.status !== "SETTLED" ||
      !item.settlement.settledAt
    )
      continue;
    events.push({
      at: item.settlement.settledAt,
      kind: "이전",
      units: item.trade.units,
      detail: `${item.trade.sellOrder.accountNo} → ${item.trade.buyOrder.accountNo}`,
      ref: `${item.trade.id}${item.settlement.transfer ? ` · tx ${shorten(item.settlement.transfer.txHash)}` : ""}`,
    });
  }
  const burn = closureOf(row.listing.code)?.burn;
  if (burn) {
    events.push({
      at: burn.requestedAt,
      kind: "소멸",
      units: burn.units,
      detail: `${burn.entries.length}개 계좌 권리 소멸`,
      ref: `${burn.operationId} · tx ${shorten(burn.txHash)}`,
    });
  }
  return events.sort((a, b) => a.at.localeCompare(b.at));
}

/** 발행인에게 주는 비식별 요약: 수량·권리자 수·변동 건수·대사 상태만 담는다. */
export function issuerSummary(applicationId: string) {
  const listing = allListings().find(
    (item) => item.applicationId === applicationId,
  );
  const row = listing ? toRow(listing) : null;
  if (!row) return null;
  return {
    productId: applicationId,
    custodian: CUSTODIAN,
    lifecycle: row.lifecycle,
    issuedUnits: row.issued.toString(),
    effectiveUnits: row.effective.toString(),
    burnedUnits: row.burned.toString(),
    holders: row.holderCount,
    reconciliation: row.recon.verdict,
    events: eventsOf(row).map((event) => ({
      at: event.at,
      kind: event.kind,
      units: event.units,
    })),
  };
}

export { formatUnits };
