// 종목 시장정보(API-151). 거래소 체결로 만든 기본 시세를 보여 준다. 결제의 근거가 아니다.
// 시세가 아직 만들어지지 않았으면 가격은 비우고 상태만 "시세 없음"으로 둔다.
// 실제 연동 시 이 계산을 GET /broker/securities/{securityId}/market-info 응답으로 바꾼다.
import { listTrades } from "@/features/trade-settlement/store";
import { kstDateKey } from "@/shared/lib/datetime";

export const MARKET_TIMEZONE = "Asia/Seoul";
/** 화면 갱신 주기(API 명세: 화면 5초 polling) */
export const MARKET_REFRESH_MS = 5_000;

export type MarketAvailability = "AVAILABLE" | "UNAVAILABLE";
export type ReferenceType = "PREVIOUS_CLOSE" | "ISSUE_PRICE";

export const REFERENCE_LABELS: Record<ReferenceType, string> = {
  PREVIOUS_CLOSE: "전일 종가",
  ISSUE_PRICE: "발행가",
};

export interface MarketInfo {
  availability: MarketAvailability;
  currentPriceWon?: string;
  referencePriceWon: string;
  referenceType: ReferenceType;
  changeAmountWon?: string;
  /** 0~1 비율(음수·1 초과 가능)을 퍼센트 문자열로 바꾼 값. 예: "-1.50" */
  changePercent?: string;
  openPriceWon?: string;
  highPriceWon?: string;
  lowPriceWon?: string;
  volume?: string;
  tradingValueWon?: string;
  /** 거래량·거래대금을 집계한 날짜(한국 시간) */
  periodDate?: string;
  asOf?: string;
}

/** 등락률을 퍼센트 문자열로 바꾼다. 소수 셋째 자리부터는 0 방향으로 버린다. */
function percentOf(change: bigint, reference: bigint): string {
  const scaled = (change * BigInt(10_000)) / reference; // 0.01% 단위, 0 방향으로 버림
  const sign = scaled < BigInt(0) ? "-" : "";
  const abs = scaled < BigInt(0) ? -scaled : scaled;
  return `${sign}${abs / BigInt(100)}.${(abs % BigInt(100)).toString().padStart(2, "0")}`;
}

/**
 * 종목의 시장정보를 체결 이력에서 만든다.
 * 집계 구간은 가장 최근 체결이 있는 날(한국 시간)이고, 기준가는 그 전날까지의 마지막 체결가(전일 종가)다.
 * 이전 체결이 없으면 발행가를 기준가로 쓴다(비교 기준일 뿐 시세가 아니다).
 */
export function marketInfoOf(
  listingCode: string,
  issuePriceWon: string,
): MarketInfo {
  const trades = listTrades()
    .filter((trade) => trade.listingCode === listingCode)
    .sort(
      (a, b) =>
        a.executedAt.localeCompare(b.executedAt) || a.id.localeCompare(b.id),
    );
  if (trades.length === 0) {
    return {
      availability: "UNAVAILABLE",
      referencePriceWon: issuePriceWon,
      referenceType: "ISSUE_PRICE",
    };
  }

  const last = trades[trades.length - 1];
  const day = kstDateKey(last.executedAt);
  const today = trades.filter((trade) => kstDateKey(trade.executedAt) === day);
  const before = trades.filter((trade) => kstDateKey(trade.executedAt) < day);
  const previous = before[before.length - 1];

  const referencePriceWon = previous ? previous.priceWon : issuePriceWon;
  const referenceType: ReferenceType = previous
    ? "PREVIOUS_CLOSE"
    : "ISSUE_PRICE";
  const prices = today.map((trade) => BigInt(trade.priceWon));
  const high = prices.reduce((max, price) => (price > max ? price : max));
  const low = prices.reduce((min, price) => (price < min ? price : min));
  const volume = today.reduce(
    (sum, trade) => sum + BigInt(trade.units),
    BigInt(0),
  );
  const value = today.reduce(
    (sum, trade) => sum + BigInt(trade.units) * BigInt(trade.priceWon),
    BigInt(0),
  );
  const current = BigInt(last.priceWon);
  const reference = BigInt(referencePriceWon);

  return {
    availability: "AVAILABLE",
    currentPriceWon: last.priceWon,
    referencePriceWon,
    referenceType,
    changeAmountWon: (current - reference).toString(),
    changePercent:
      reference > BigInt(0)
        ? percentOf(current - reference, reference)
        : undefined,
    openPriceWon: today[0].priceWon,
    highPriceWon: high.toString(),
    lowPriceWon: low.toString(),
    volume: volume.toString(),
    tradingValueWon: value.toString(),
    periodDate: day,
    asOf: last.executedAt,
  };
}
