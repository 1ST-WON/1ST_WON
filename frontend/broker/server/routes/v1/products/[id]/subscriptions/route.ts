import { problem } from "@/shared/lib/problem";
import { subscribe } from "@/features/subscriptions/store";

// MTS 청약 접수. Idempotency-Key 헤더로 중복 접수를 막는다.
// 투자자 인증은 MTS 연동 시 붙인다(현재는 모의).
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  const instance = `/api/v1/products/${id}/subscriptions`;
  const idempotencyKey = request.headers.get("Idempotency-Key")?.trim() ?? "";
  if (!idempotencyKey)
    return problem(
      400,
      "Idempotency-Key 헤더가 필요합니다.",
      instance,
      "SUB-400",
    );

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return problem(400, "요청 형식이 올바르지 않습니다.", instance, "SUB-400");
  }
  const { investorId, investorName, investorType, units } = body;
  if (
    typeof investorId !== "string" ||
    typeof investorName !== "string" ||
    (investorType !== "INDIVIDUAL" && investorType !== "CORPORATE") ||
    typeof units !== "string"
  ) {
    return problem(
      400,
      "investorId, investorName, investorType, units(문자열)를 확인해 주세요.",
      instance,
      "SUB-400",
    );
  }

  const result = subscribe(id, {
    investorId,
    investorName,
    investorType,
    units,
    idempotencyKey,
  });
  if (!result.ok)
    return problem(result.status, result.message, instance, result.code);
  const {
    id: subscriptionId,
    units: subscribedUnits,
    depositWon,
    subscribedAt,
  } = result.subscription;
  return Response.json(
    {
      id: subscriptionId,
      investorId,
      units: subscribedUnits,
      depositWon,
      subscribedAt,
    },
    { status: result.replayed ? 200 : 201 },
  );
}
