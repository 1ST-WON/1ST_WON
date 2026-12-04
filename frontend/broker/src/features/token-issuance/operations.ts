import {
  ChainAdminError,
  assertIssuanceReady,
} from "@/features/chain-admin/store";
import { currentUser } from "@/features/portal/data";
import { failureMessageOf } from "@/shared/api/errors";
import { SESSION_EXPIRED_MESSAGE, hasValidSession } from "@/shared/lib/auth";
import {
  IssuanceRuleError,
  confirmIssuance,
  finalizeIssuance,
  lockIssuanceManifest,
  registerIssuanceApproval,
  simulateIssuanceFailure,
} from "./store";
import type { ActionResult } from "./types";

async function run(mutate: (nowIso: string) => void): Promise<ActionResult> {
  if (!(await hasValidSession()))
    return { ok: false, message: SESSION_EXPIRED_MESSAGE };
  try {
    mutate(new Date().toISOString());
  } catch (error) {
    if (error instanceof IssuanceRuleError || error instanceof ChainAdminError)
      return { ok: false, message: error.message };
    throw error;
  }

  return { ok: true };
}

export async function lockIssuanceManifestAction(
  productNo: string,
): Promise<ActionResult> {
  return run((now) => {
    // 종목·컨트랙트·신원 등록이 끝나 있어야 발행 작업을 만든다.
    assertIssuanceReady(productNo);
    lockIssuanceManifest(productNo, currentUser.name, now);
  });
}

export async function registerOwnerApprovalAction(
  productNo: string,
  txHash: string,
): Promise<ActionResult> {
  return run((now) =>
    registerIssuanceApproval(productNo, txHash, currentUser.name, now),
  );
}

export async function finalizeIssuanceAction(
  productNo: string,
): Promise<ActionResult> {
  if (!(await hasValidSession()))
    return { ok: false, message: SESSION_EXPIRED_MESSAGE };
  let failure: ReturnType<typeof finalizeIssuance>;
  try {
    failure = finalizeIssuance(
      productNo,
      currentUser.name,
      new Date().toISOString(),
    );
  } catch (error) {
    if (error instanceof IssuanceRuleError)
      return { ok: false, message: error.message };
    throw error;
  }
  // 처리 실패도 상태가 바뀐 것이므로 화면을 다시 불러온다.

  if (failure) {
    return {
      ok: false,
      message: `발행을 보류했습니다 (${failure.failureCode}): ${failureMessageOf(failure.failureCode)} ${failure.detail}`,
    };
  }
  return { ok: true };
}

/** 개발 환경 시연용: 처리 중인 발행을 실패 상태로 만든다. */
export async function simulateIssuanceFailureAction(
  productNo: string,
): Promise<ActionResult> {
  if (process.env.NODE_ENV === "production")
    return { ok: false, message: "시연 기능은 운영 환경에서 쓸 수 없습니다." };
  return run((now) => simulateIssuanceFailure(productNo, now));
}

export async function confirmIssuanceAction(
  productNo: string,
): Promise<ActionResult> {
  return run((now) => confirmIssuance(productNo, currentUser.name, now));
}
