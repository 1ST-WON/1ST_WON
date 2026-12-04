// 기업 웹이 호출하는 수신·조회 API의 공통 처리. 규칙 위반은 Problem Details로 돌려준다.
import { problem } from "@/shared/lib/problem";
import { DistributionRuleError } from "./store";

function statusOf(code: string): number {
  if (code === "DST-404") return 404;
  if (["DST-001", "DST-002", "DST-003", "DST-004"].includes(code)) return 400;
  if (code === "DST-409") return 409;
  return 422;
}

export function handleDistributionApi(
  instance: string,
  run: () => Response,
): Response {
  try {
    return run();
  } catch (error) {
    if (error instanceof DistributionRuleError)
      return problem(statusOf(error.code), error.message, instance, error.code);
    throw error;
  }
}

export async function readJson(
  request: Request,
): Promise<Record<string, unknown> | null> {
  try {
    const body: unknown = await request.json();
    return typeof body === "object" && body !== null
      ? (body as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

export function text(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}
