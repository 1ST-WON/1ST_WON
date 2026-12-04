import { currentUser } from "@/features/portal/data";
import { SESSION_EXPIRED_MESSAGE, hasValidSession } from "@/shared/lib/auth";
import {
  SubscriptionRuleError,
  executeAllocation,
  finalizeAllocation,
} from "./store";
import type { ActionResult } from "./types";

async function run(mutate: (nowIso: string) => void): Promise<ActionResult> {
  if (!(await hasValidSession()))
    return { ok: false, message: SESSION_EXPIRED_MESSAGE };
  try {
    mutate(new Date().toISOString());
  } catch (error) {
    if (error instanceof SubscriptionRuleError)
      return { ok: false, message: error.message };
    throw error;
  }
  // 배정 결과는 청약 현황과 이후 납입·환불 단계에서도 읽는다.

  return { ok: true };
}

export async function executeAllocationAction(
  productNo: string,
): Promise<ActionResult> {
  return run((now) => executeAllocation(productNo, currentUser.name, now));
}

export async function finalizeAllocationAction(
  productNo: string,
): Promise<ActionResult> {
  return run((now) => finalizeAllocation(productNo, currentUser.name, now));
}
