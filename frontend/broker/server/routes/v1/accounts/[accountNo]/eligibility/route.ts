import {
  updateEligibility,
  type AccountState,
} from "@/features/token-issuance/eligibility";
import { problem } from "@/shared/lib/problem";

// 계좌관리기관·MTS의 계좌 상태 갱신 수신. 최초 권리 기재 전에 수신 계좌의 적격성 확인에 쓴다.
// 주소와 필드는 연동 명세가 확정되기 전의 임시 형식이다.
const STATES: AccountState[] = ["ACTIVE", "RESTRICTED", "CLOSED"];

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ accountNo: string }> },
) {
  const { accountNo } = await params;

  const instance = `/api/v1/accounts/${accountNo}/eligibility`;
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return problem(400, "요청 형식이 올바르지 않습니다.", instance, "ACC-400");
  }
  const { kycVerified, status } = body;
  if (kycVerified !== undefined && typeof kycVerified !== "boolean") {
    return problem(
      400,
      "kycVerified는 true 또는 false여야 합니다.",
      instance,
      "ACC-400",
    );
  }
  if (status !== undefined && !STATES.includes(status as AccountState)) {
    return problem(
      400,
      "status는 ACTIVE, RESTRICTED, CLOSED 중 하나여야 합니다.",
      instance,
      "ACC-400",
    );
  }
  if (kycVerified === undefined && status === undefined) {
    return problem(
      400,
      "kycVerified 또는 status가 필요합니다.",
      instance,
      "ACC-400",
    );
  }
  const next = updateEligibility(accountNo, {
    ...(kycVerified !== undefined ? { kycVerified } : {}),
    ...(status !== undefined ? { status: status as AccountState } : {}),
  });

  return Response.json({ accountNo, ...next });
}
