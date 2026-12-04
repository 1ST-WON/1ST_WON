import { issuerSummary } from "@/features/rights-ledger/store";
import { problem } from "@/shared/lib/problem";

// 기업 웹의 발행증권 요약 조회. 관리 대상 기관, 수량, 권리자 수, 비식별 권리 변동, 대사 상태만 주고 내부 장애 상세는 내보내지 않는다.
// 주소와 필드는 기업 웹 연동 명세가 확정되기 전의 임시 형식이다.
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  const summary = issuerSummary(id);
  if (!summary)
    return problem(
      404,
      "발행증권을 찾을 수 없습니다.",
      `/api/v1/products/${id}/securities-summary`,
      "SEC-404",
    );
  return Response.json(summary);
}
