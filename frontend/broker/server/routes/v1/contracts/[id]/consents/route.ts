import { ContractRuleError, receiveConsent } from "@/features/contracts/store";
import { problem } from "@/shared/lib/problem";

// 발행인(기업 웹)의 모의 계약 동의. 동의는 대상 계약 버전에만 적용한다.
// 주소와 필드는 기업 웹 연동 명세가 확정되기 전의 임시 형식이다. 발행인 인증은 연동 시 붙인다.
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  const instance = `/api/v1/contracts/${id}/consents`;

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return problem(400, "요청 형식이 올바르지 않습니다.", instance, "CTR-400");
  }
  const { consentedBy, version } = body;
  if (
    typeof consentedBy !== "string" ||
    typeof version !== "number" ||
    !Number.isInteger(version)
  ) {
    return problem(
      400,
      "consentedBy(문자열), version(정수)을 확인해 주세요.",
      instance,
      "CTR-400",
    );
  }

  try {
    const { replayed } = receiveConsent(
      id,
      { consentedBy, version },
      new Date().toISOString(),
    );

    return Response.json(
      { contractId: id, version, consentedBy },
      { status: replayed ? 200 : 201 },
    );
  } catch (error) {
    if (error instanceof ContractRuleError) {
      const status =
        error.code === "CTR-404" ? 404 : error.code === "CTR-403" ? 403 : 409;
      return problem(status, error.message, instance, error.code);
    }
    throw error;
  }
}
