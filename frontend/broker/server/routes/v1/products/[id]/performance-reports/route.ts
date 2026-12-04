import {
  handleDistributionApi,
  readJson,
  text,
} from "@/features/distribution/api";
import { submitReport } from "@/features/distribution/store";
import { problem } from "@/shared/lib/problem";

// 기업 웹의 사업 실적 제출. 사업당 분배는 1회라 반려된 뒤에만 새 버전으로 다시 낼 수 있다.
// 주소와 필드는 기업 웹 연동 명세가 확정되기 전의 임시 형식이다. 발행인 인증은 연동 시 붙인다.
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  const instance = `/api/v1/products/${id}/performance-reports`;
  const body = await readJson(request);
  const revenueWon = text(body?.revenueWon);
  const costWon = text(body?.costWon);
  const summary = text(body?.summary);
  if (!revenueWon || !costWon || !summary) {
    return problem(
      400,
      "revenueWon, costWon(문자열), summary를 확인해 주세요.",
      instance,
      "DST-001",
    );
  }
  return handleDistributionApi(instance, () => {
    const report = submitReport(
      {
        applicationId: id,
        revenueWon,
        costWon,
        summary,
        evidenceName: text(body?.evidenceName) ?? "",
      },
      new Date().toISOString(),
    );
    return Response.json(
      {
        id: report.id,
        period: report.period,
        version: report.version,
        status: report.status,
      },
      { status: 201 },
    );
  });
}
