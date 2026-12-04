// 모의 계좌 잔고. 처음 값(예수금·고객계좌부 보유 좌수)에서 결제 확정으로 바뀐 만큼만 여기에 쌓는다.
// 주문 저장소와 결제 저장소가 함께 읽도록 다른 저장소를 가져오지 않는다.

/** 투자자 계좌마다 시연용으로 가진 원화 예수금 */
export const INITIAL_CASH_WON = BigInt(50_000_000);

const globalStore = globalThis as typeof globalThis & {
  __tradeBalances?: {
    cash: Map<string, bigint>;
    units: Map<string, bigint>;
    /** 주문번호 → 결제가 확정된 체결 수량 */
    settledByOrder: Map<string, bigint>;
    /** 결제가 확정된 체결 ID (같은 체결은 한 번만 반영) */
    settledTrades: Set<string>;
    /** 증권사 수수료 수익 누계 */
    feeIncome: { value: bigint };
    /** 종목별 누적 소멸 좌수 */
    burned: Map<string, bigint>;
    /** 종목·계좌별 소멸 좌수 */
    burnedByAccount: Map<string, bigint>;
  };
};

function state() {
  globalStore.__tradeBalances ??= {
    cash: new Map(),
    units: new Map(),
    settledByOrder: new Map(),
    settledTrades: new Set(),
    feeIncome: { value: BigInt(0) },
    burned: new Map(),
    burnedByAccount: new Map(),
  };
  return globalStore.__tradeBalances;
}

const unitKey = (listingCode: string, accountNo: string) =>
  `${listingCode}|${accountNo}`;

export function cashOf(accountNo: string): bigint {
  return INITIAL_CASH_WON + (state().cash.get(accountNo) ?? BigInt(0));
}

export function unitsDeltaOf(listingCode: string, accountNo: string): bigint {
  return state().units.get(unitKey(listingCode, accountNo)) ?? BigInt(0);
}

export function settledUnitsOf(orderId: string): bigint {
  return state().settledByOrder.get(orderId) ?? BigInt(0);
}

export function isTradeSettled(tradeId: string): boolean {
  return state().settledTrades.has(tradeId);
}

export function burnedOf(listingCode: string, accountNo: string): bigint {
  return (
    state().burnedByAccount.get(unitKey(listingCode, accountNo)) ?? BigInt(0)
  );
}

export function burnedTotal(listingCode: string): bigint {
  return state().burned.get(listingCode) ?? BigInt(0);
}

/** 권리 소멸 반영: 계좌부 보유 좌수를 줄이고 종목의 누적 소멸 좌수를 늘린다. */
export function applyBurn(
  listingCode: string,
  accountNo: string,
  units: bigint,
) {
  const s = state();
  s.units.set(
    unitKey(listingCode, accountNo),
    (s.units.get(unitKey(listingCode, accountNo)) ?? BigInt(0)) - units,
  );
  s.burned.set(listingCode, (s.burned.get(listingCode) ?? BigInt(0)) + units);
  s.burnedByAccount.set(
    unitKey(listingCode, accountNo),
    (s.burnedByAccount.get(unitKey(listingCode, accountNo)) ?? BigInt(0)) +
      units,
  );
}

export interface SettlementEffect {
  tradeId: string;
  listingCode: string;
  buyerAccountNo: string;
  sellerAccountNo: string;
  buyOrderId: string;
  sellOrderId: string;
  units: bigint;
  buyerDebit: bigint;
  sellerCredit: bigint;
  feeIncome: bigint;
}

/**
 * 결제 확정 반영. 원화(매수 차감·매도 지급)·수수료·양 계좌부·주문별 소진 수량을 한 번에 바꾼다.
 * 같은 체결 ID는 한 번만 반영하고, 값 검증은 호출하는 쪽이 끝낸 뒤 부른다.
 */
export function applySettlement(effect: SettlementEffect): boolean {
  const s = state();
  if (s.settledTrades.has(effect.tradeId)) return false;
  const add = <K>(map: Map<K, bigint>, key: K, value: bigint) =>
    map.set(key, (map.get(key) ?? BigInt(0)) + value);
  add(s.cash, effect.buyerAccountNo, -effect.buyerDebit);
  add(s.cash, effect.sellerAccountNo, effect.sellerCredit);
  add(
    s.units,
    unitKey(effect.listingCode, effect.buyerAccountNo),
    effect.units,
  );
  add(
    s.units,
    unitKey(effect.listingCode, effect.sellerAccountNo),
    -effect.units,
  );
  add(s.settledByOrder, effect.buyOrderId, effect.units);
  add(s.settledByOrder, effect.sellOrderId, effect.units);
  s.feeIncome.value += effect.feeIncome;
  s.settledTrades.add(effect.tradeId);
  return true;
}
