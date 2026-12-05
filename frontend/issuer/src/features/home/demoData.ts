// 시연용 예시 사업(WattON). 서버 데이터가 아니라 mock 모드에서만 화면에 쓴다.
export const DAY_MS = 86_400_000;

export const DEMO_LIVE = {
  name: "WattON Charge 1.0",
  description: "우리 동네를 잇는 전기차 충전 인프라",
  targetAmount: "100000000",
  issuePrice: BigInt(10000),
  units: BigInt(10000),
  tradeCount: BigInt(23),
  tradedQuantity: BigInt(1240),
  startAt: Date.UTC(2026, 5, 1),
  endAt: Date.UTC(2026, 10, 30),
  asOf: "11-30 15:00",
};

export const DEMO_PAST = {
  name: "WattON Pilot 0.9",
  targetAmount: "100000000",
};

export type DemoTrade = { t: number; price: bigint; volume: bigint };

const TRADE_DAYS = [
  0, 6, 15, 23, 34, 47, 58, 71, 84, 97, 111, 124, 139, 152, 163, 172, 182,
];
const TRADE_PRICES = [
  10000, 10000, 9950, 9950, 10050, 10050, 10050, 9900, 9900, 9775, 9775, 9875,
  9725, 9725, 9800, 9800, 9800,
];
const RAW_VOLUMES = [
  120, 30, 55, 70, 30, 150, 40, 30, 160, 45, 80, 55, 60, 75, 35, 85, 100,
];
const REMAINDER_INDEX = 8;

// 체결 수량 합이 정확히 DEMO_LIVE.tradedQuantity가 되도록 비례 배분한 뒤 남는 수량을 한 건에 몰아 준다.
export function buildDemoTrades(): DemoTrade[] {
  const total = DEMO_LIVE.tradedQuantity;
  const rawSum = RAW_VOLUMES.reduce((sum, v) => sum + BigInt(v), BigInt(0));
  const volumes = RAW_VOLUMES.map(
    (v) => (BigInt(v) * total * BigInt(2) + rawSum) / (rawSum * BigInt(2)),
  );
  const assigned = volumes.reduce((sum, v) => sum + v, BigInt(0));
  volumes[REMAINDER_INDEX] += total - assigned;
  return TRADE_DAYS.map((day, i) => ({
    t: DEMO_LIVE.startAt + day * DAY_MS,
    price: BigInt(TRADE_PRICES[i]),
    volume: volumes[i],
  }));
}

export function currentDemoPrice() {
  return buildDemoTrades().at(-1)?.price ?? DEMO_LIVE.issuePrice;
}
