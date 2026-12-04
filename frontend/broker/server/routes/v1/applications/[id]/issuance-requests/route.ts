import {
  RequestRuleError,
  submitRequest,
} from "@/features/issuance-requests/store";
import { problem } from "@/shared/lib/problem";

// 기업 웹의 발행 신청 제출. 사업 심사가 승인된 사업만 신청할 수 있고, 같은 신청을 반복해도 중복 건을 만들지 않는다.
// 주소와 필드는 기업 웹 연동 명세가 확정되기 전의 임시 형식이다. 발행인 인증은 연동 시 붙인다.
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  const instance = `/api/v1/applications/${id}/issuance-requests`;
  let body: Record<string, unknown> = {};
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    // 본문이 없어도 신청할 수 있다(사유는 선택).
  }
  const reason = typeof body.reason === "string" ? body.reason : "";
  if (reason.length > 500)
    return problem(
      400,
      "신청 사유는 500자 이내로 입력해 주세요.",
      instance,
      "ISR-001",
    );

  try {
    const { request: created, replayed } = submitRequest(id, reason);

    return Response.json(
      { id: created.id, applicationId: id, status: created.status },
      { status: replayed ? 200 : 201 },
    );
  } catch (error) {
    if (error instanceof RequestRuleError) {
      const status =
        error.code === "ISR-404" ? 404 : error.code === "ISR-403" ? 403 : 409;
      return problem(status, error.message, instance, error.code);
    }
    throw error;
  }
}
