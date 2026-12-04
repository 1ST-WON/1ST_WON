import { SESSION_EXPIRED_MESSAGE, hasValidSession } from "@/shared/lib/auth";
import { currentUser } from "@/features/portal/data";
import {
  IssuanceRuleError,
  applyMockKostoResponse,
  getIssuance,
  latestRequest,
  receiveDepositoryResult,
  requestIssuance,
  type MockKostoResponse,
} from "./store";
import type { ActionResult } from "./types";

/** 모의 예탁원이 불일치 결과를 낼 때 빼는 좌수(시연용) */
const MOCK_MISMATCH_UNITS = BigInt(3);

async function run(id: string, mutate: () => void): Promise<ActionResult> {
  if (!(await hasValidSession()))
    return { ok: false, message: SESSION_EXPIRED_MESSAGE };
  try {
    mutate();
  } catch (error) {
    if (error instanceof IssuanceRuleError)
      return { ok: false, message: error.message };
    throw error;
  }

  return { ok: true };
}

export async function requestIssuanceAction(
  id: string,
  idempotencyKey: string,
): Promise<ActionResult> {
  return run(id, () => {
    requestIssuance(id, String(idempotencyKey ?? ""), currentUser.name);
  });
}

export async function mockKostoAction(
  id: string,
  response: MockKostoResponse,
  reason?: string,
): Promise<ActionResult> {
  if (!["PROCESSING", "COMPLETE", "FAIL"].includes(response)) {
    return { ok: false, message: "알 수 없는 응답입니다." };
  }
  const note = typeof reason === "string" ? reason.slice(0, 200) : undefined;
  return run(id, () => applyMockKostoResponse(id, response, note));
}

export async function mockDepositoryAction(
  id: string,
  mode: "MATCH" | "MISMATCH",
): Promise<ActionResult> {
  return run(id, () => {
    const issuance = getIssuance(id);
    const issued = BigInt(
      (issuance && latestRequest(issuance.record)?.units) ?? "0",
    );
    const registered =
      mode === "MISMATCH" && issued > MOCK_MISMATCH_UNITS
        ? issued - MOCK_MISMATCH_UNITS
        : issued;
    receiveDepositoryResult(id, registered.toString());
  });
}
