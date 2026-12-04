import { currentUser } from "@/features/portal/data";
import { SESSION_EXPIRED_MESSAGE, hasValidSession } from "@/shared/lib/auth";
import {
  ClosureRuleError,
  enterStandby,
  reconcileClosure,
  registerBurnApproval,
} from "./store";
import type { ActionResult } from "@/features/applications/types";

async function run(mutate: (nowIso: string) => void): Promise<ActionResult> {
  if (!(await hasValidSession()))
    return { ok: false, message: SESSION_EXPIRED_MESSAGE };
  try {
    mutate(new Date().toISOString());
  } catch (error) {
    if (error instanceof ClosureRuleError)
      return { ok: false, message: error.message };
    // 종목 상태 변경 등 다른 저장소의 규칙 위반도 같은 방식으로 알려 준다.
    if (error instanceof Error && "code" in error)
      return { ok: false, message: error.message };
    throw error;
  }

  return { ok: true };
}

export async function enterStandbyAction(
  listingCode: string,
): Promise<ActionResult> {
  return run((now) => enterStandby(listingCode, currentUser.name, now));
}

export async function registerBurnApprovalAction(
  listingCode: string,
  txHash: string,
): Promise<ActionResult> {
  return run((now) =>
    registerBurnApproval(listingCode, txHash, currentUser.name, now),
  );
}

export async function reconcileClosureAction(
  listingCode: string,
): Promise<ActionResult> {
  return run((now) => reconcileClosure(listingCode, currentUser.name, now));
}
