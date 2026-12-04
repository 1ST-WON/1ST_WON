import { confirmProspectus } from "@/features/subscriptions/store";
import { problem } from "@/shared/lib/problem";

// MTS 투자설명서 확인 기록. 청약(POST .../subscriptions) 전에 현재 설명서 버전을 확인해야 한다.
// 주소와 필드는 MTS 연동 명세가 확정되기 전의 임시 형식이다. 투자자 인증은 MTS 연동 시 붙인다.
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  const instance = `/api/v1/products/${id}/prospectus-confirmations`;

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return problem(400, "요청 형식이 올바르지 않습니다.", instance, "SUB-400");
  }
  const { investorId, version } = body;
  if (
    typeof investorId !== "string" ||
    typeof version !== "number" ||
    !Number.isInteger(version)
  ) {
    return problem(
      400,
      "investorId(문자열), version(정수)을 확인해 주세요.",
      instance,
      "SUB-400",
    );
  }

  const result = confirmProspectus(id, {
    investorId: investorId.trim().toUpperCase(),
    version,
  });
  if (!result.ok)
    return problem(result.status, result.message, instance, result.code);

  return Response.json(
    { productId: id, investorId, version },
    { status: result.replayed ? 200 : 201 },
  );
}
