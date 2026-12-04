// MTS·거래소가 호출하는 수신 API의 공통 처리. 규칙 위반은 Problem Details로 돌려준다.
import { problem } from "@/shared/lib/problem";
import { OrderRuleError } from "./store";

function statusOf(code: string): number {
  if (code === "ORD-404") return 404;
  if (["ORD-001", "ORD-002", "ORD-003"].includes(code)) return 400;
  if (["ORD-423", "ORD-425"].includes(code)) return 422;
  return 409;
}

/** 수신 처리 함수를 실행하고, 주문 규칙 위반은 문제 응답으로 바꾼다. 성공하면 주문 화면을 다시 그리게 한다. */
export function handleOrderApi(
  instance: string,
  run: () => Response,
): Response {
  try {
    return run();
  } catch (error) {
    if (error instanceof OrderRuleError)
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
