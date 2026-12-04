import {
  ApplicationRuleError,
  receiveSupplement,
} from "@/features/applications/store";
import { problem } from "@/shared/lib/problem";

// 기업 웹의 사업 심사 보완 제출. 보완 요청 상태에서만 받고, 제출할 때마다 새 제출 버전이 생긴다(이전 버전은 보존).
// 주소와 필드는 기업 웹 연동 명세가 확정되기 전의 임시 형식이다. 발행인 인증은 연동 시 붙인다.
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  const instance = `/api/v1/applications/${id}/supplements`;
  let body: Record<string, unknown> = {};
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    // 본문이 없으면 보완 필요로 표시된 서류를 다시 낸 것으로 본다.
  }
  const note = typeof body.note === "string" ? body.note : undefined;
  const documentIds = Array.isArray(body.documentIds)
    ? body.documentIds.filter(
        (item): item is string => typeof item === "string",
      )
    : undefined;
  if (note && note.length > 500)
    return problem(
      400,
      "보완 설명은 500자 이내로 입력해 주세요.",
      instance,
      "APP-001",
    );

  try {
    receiveSupplement(id, { note, documentIds }, new Date().toISOString());

    return Response.json(
      { applicationId: id, status: "REVIEW" },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof ApplicationRuleError) {
      const status =
        error.code === "APP-404" ? 404 : error.code === "APP-422" ? 422 : 409;
      return problem(status, error.message, instance, error.code);
    }
    throw error;
  }
}
