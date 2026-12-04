// 발행 명세(REQ-SEC-016). 납입 정산과 환불이 끝난 뒤 유효 납입을 기준으로 최종 발행 좌수, 확정 조달금액, 투자자 이익배분율을 확정한 기록이다.
// 전자등록 요청, 토큰 발행, 조달금 지급이 이 명세의 수량을 이어 받는다. 배정 결과와 납입 기록에서 계산하므로 별도로 어긋날 수 없다.
import { getListing } from "@/features/subscriptions/store";

export interface IssuanceSpec {
  specNo: string;
  applicationId: string;
  /** 발행 진행 여부. 미달 취소면 발행 좌수·조달금액이 0이다. */
  issued: boolean;
  unitPriceWon: string;
  /** 최종 발행 좌수 */
  issuedUnits: string;
  /** 유효 납입 합계 */
  paidWon: string;
  /** 확정 조달금액 = 최종 발행 좌수 × 발행단가 */
  confirmedAmountWon: string;
  /** 확정 투자자 이익배분율(bp) */
  investorShareBp: string;
  companyShareBp: string;
  /** 발행 대상(배정을 받은) 투자자 수 */
  investorCount: number;
  /** 환불 처리까지 끝난 시각 */
  generatedAt: string;
  /** 유효 납입과 확정 조달금액이 같은지 */
  consistent: boolean;
}

/** 배정이 확정되고 환불까지 끝난 상품만 발행 명세가 있다. */
export function issuanceSpecOf(applicationId: string): IssuanceSpec | null {
  const listing = getListing(applicationId);
  const allocation = listing?.book.allocation;
  const unitPrice = listing?.offering.product.settings.terms?.unitPriceWon;
  if (!listing || !allocation?.confirmedAt || !unitPrice) return null;
  if (allocation.rows.some((row) => row.refundStatus === "PENDING"))
    return null;

  const issued = allocation.outcome !== "FAILED";
  const issuedUnits = issued ? allocation.issuedUnits : "0";
  const paid = allocation.rows.reduce(
    (sum, row) => sum + BigInt(row.paymentWon),
    BigInt(0),
  );
  const confirmed = BigInt(issuedUnits) * BigInt(unitPrice);
  const refundTimes = allocation.rows.flatMap((row) =>
    row.refundedAt ? [row.refundedAt] : [],
  );
  const generatedAt =
    [allocation.confirmedAt, ...refundTimes].sort().at(-1) ??
    allocation.confirmedAt;
  return {
    specNo: `ISP-2026-${applicationId.slice(-4)}`,
    applicationId,
    issued,
    unitPriceWon: unitPrice,
    issuedUnits,
    paidWon: paid.toString(),
    confirmedAmountWon: confirmed.toString(),
    investorShareBp: issued ? allocation.investorShareBp : "0",
    companyShareBp: issued ? allocation.companyShareBp : "10000",
    investorCount: issued
      ? allocation.rows.filter((row) => BigInt(row.allocatedUnits) > BigInt(0))
          .length
      : 0,
    generatedAt,
    consistent: paid === confirmed,
  };
}
