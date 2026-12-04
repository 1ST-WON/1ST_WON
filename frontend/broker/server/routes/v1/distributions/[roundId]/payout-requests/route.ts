import {
  handleDistributionApi,
  readJson,
  text,
} from "@/features/distribution/api";
import { receivePayoutRequest } from "@/features/distribution/store";
import { problem } from "@/shared/lib/problem";

// 기업 웹의 분배금 지급 요청. 같은 회차의 중복 요청은 새로 만들지 않는다.
// 주소와 필드는 기업 웹 연동 명세가 확정되기 전의 임시 형식이다.
export async function POST(
  request: Request,
  { params }: { params: Promise<{ roundId: string }> },
) {
  const { roundId } = await params;

  const instance = `/api/v1/distributions/${roundId}/payout-requests`;
  const body = await readJson(request);
  const fundedWon = text(body?.fundedWon);
  if (fundedWon === undefined)
    return problem(
      400,
      "fundedWon(확인된 지급 재원, 문자열)을 확인해 주세요.",
      instance,
      "DST-002",
    );
  return handleDistributionApi(instance, () => {
    const { request: created, replayed } = receivePayoutRequest(
      roundId,
      fundedWon,
      new Date().toISOString(),
    );
    return Response.json(
      { roundId, fundedWon: created.fundedWon, payees: created.items.length },
      { status: replayed ? 200 : 201 },
    );
  });
}
