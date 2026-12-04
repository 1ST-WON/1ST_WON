import { problem } from "@/shared/lib/problem";
import { investorSubscriptionView } from "@/features/subscriptions/store";

// MTS 투자자 본인 청약·배정 결과 조회. 배정 결과는 확정 후에만 담긴다.
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string; investorId: string }> },
) {
  const { id, investorId } = await params;

  const view = investorSubscriptionView(id, investorId);
  if (!view) {
    return problem(
      404,
      "청약 내역이 없습니다.",
      `/api/v1/products/${id}/subscriptions/${investorId}`,
      "SUB-404",
    );
  }
  return Response.json(view);
}
