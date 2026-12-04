import { roundRowsOfApplication } from "@/features/distribution/store";

// 기업 웹의 이익분배 정산 내역 조회. 회사별 합계와 상태만 주고 개별 권리자 식별정보는 내보내지 않는다.
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  const rounds = roundRowsOfApplication(id).map((row) => ({
    roundId: row.round.id,
    period: row.round.period,
    baseDate: row.round.baseDate,
    holders: row.round.items.length,
    payees: row.payeeCount,
    plannedWon: row.round.investorTotalWon,
    paidWon: row.paidWon.toString(),
    unpaidWon: row.unpaidWon.toString(),
    status: row.roundStatus,
    payoutProgress: row.status,
  }));
  return Response.json({ productId: id, rounds });
}
