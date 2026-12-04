// 상품 설정 계산 규칙. 화면(미리보기)과 서버(검증)가 같은 함수를 쓴다.
import { percentOfWon, unitsForAmount } from "@/shared/lib/money";
import { FULL_BP } from "@/shared/lib/percent";

// 12/2 시연 정책: 최소 성립 비율은 100%로 고정한다. (법정 공통 기준이 아닌 프로젝트 시연 정책)
export const MIN_SUCCESS_RATE_RANGE = { min: 100, max: 100 } as const;

// 12/2 시연 정책: 개인 누적 청약한도는 모집 좌수의 30%(정수 좌 기준)다.
const LIMIT_PERCENT = 30;

/** 최소 성립 좌수 = 모집 좌수 × 비율(올림) */
export function minUnitsFor(units: string, ratePercent: string): string {
  const numerator = BigInt(units) * BigInt(ratePercent);
  const hundred = BigInt(100);
  return ((numerator + hundred - BigInt(1)) / hundred).toString();
}

export function isValidSuccessRate(ratePercent: string): boolean {
  if (!/^[0-9]{1,3}$/.test(ratePercent)) return false;
  const rate = BigInt(ratePercent);
  return (
    rate >= BigInt(MIN_SUCCESS_RATE_RANGE.min) &&
    rate <= BigInt(MIN_SUCCESS_RATE_RANGE.max)
  );
}

export interface TermsPreview {
  units: string | null;
  minUnits: string | null;
}

export function previewTerms(
  totalAmountWon: string,
  unitPriceWon: string,
  ratePercent: string,
): TermsPreview {
  if (
    !/^[1-9][0-9]*$/.test(totalAmountWon) ||
    !/^[1-9][0-9]*$/.test(unitPriceWon)
  ) {
    return { units: null, minUnits: null };
  }
  const units = unitsForAmount(totalAmountWon, unitPriceWon);
  const minUnits =
    units && isValidSuccessRate(ratePercent)
      ? minUnitsFor(units, ratePercent)
      : null;
  return { units, minUnits };
}

/**
 * 부분 성립 시 수익배분 비율.
 * 투자자 몫 = 설계 비율 × (실제 발행 좌수 ÷ 모집 좌수), 0.01% 미만은 버리고 나머지는 기업 몫이다.
 */
export function scaledShares(
  investorShareBp: string,
  issuedUnits: string,
  units: string,
) {
  const investor =
    (BigInt(investorShareBp) * BigInt(issuedUnits)) / BigInt(units);
  return {
    investorShareBp: investor.toString(),
    companyShareBp: (BigInt(FULL_BP) - investor).toString(),
  };
}

export function exampleSubscriptionLimit(totalAmountWon: string): string {
  return percentOfWon(totalAmountWon, LIMIT_PERCENT);
}
