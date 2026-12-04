// 거래대금·수수료 산정. 12/2 시연 정책: 매매 중개 수수료는 편도 0.2%, 체결별 원 미만 내림.
export const FEE_RATE_PERMILLE = 2;

/** 체결별 거래대금 */
export function tradeAmountOf(units: string, priceWon: string): bigint {
  return BigInt(units) * BigInt(priceWon);
}

/** 편도 수수료(원 미만 내림). 매수·매도 양쪽에 각각 부과한다. */
export function feeOf(amount: bigint): bigint {
  return (amount * BigInt(FEE_RATE_PERMILLE)) / BigInt(1000);
}

export interface TradeAmounts {
  amount: bigint;
  /** 편도 수수료(매수·매도 각각) */
  fee: bigint;
  /** 매수 계좌 차감액 = 거래대금 + 수수료 */
  buyerDebit: bigint;
  /** 매도 계좌 지급액 = 거래대금 − 수수료 */
  sellerCredit: bigint;
  /** 증권사 수수료 수익 = 양쪽 수수료 합 */
  feeIncome: bigint;
}

export function amountsOf(units: string, priceWon: string): TradeAmounts {
  const amount = tradeAmountOf(units, priceWon);
  const fee = feeOf(amount);
  return {
    amount,
    fee,
    buyerDebit: amount + fee,
    sellerCredit: amount - fee,
    feeIncome: fee * BigInt(2),
  };
}

/** 주문 예약금: 주문 단가 기준 거래대금과 수수료(올림)를 미리 묶어 둔다. */
export function reserveOf(units: bigint, priceWon: bigint): bigint {
  const amount = units * priceWon;
  const fee = (amount * BigInt(FEE_RATE_PERMILLE) + BigInt(999)) / BigInt(1000);
  return amount + fee;
}
