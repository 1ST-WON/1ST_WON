import { currentUser } from "@/features/portal/data";
import { SESSION_EXPIRED_MESSAGE, hasValidSession } from "@/shared/lib/auth";
import {
  PayoutRuleError,
  completePayout,
  registerPlan,
  requestPayout,
} from "./store";
import type { ActionResult } from "./types";

async function run(mutate: (nowIso: string) => void): Promise<ActionResult> {
  if (!(await hasValidSession()))
    return { ok: false, message: SESSION_EXPIRED_MESSAGE };
  try {
    mutate(new Date().toISOString());
  } catch (error) {
    if (error instanceof PayoutRuleError)
      return { ok: false, message: error.message };
    throw error;
  }

  return { ok: true };
}

export async function registerPlanAction(
  productNo: string,
  planDate: string,
  memo: string,
): Promise<ActionResult> {
  return run((now) =>
    registerPlan(productNo, { planDate, memo }, currentUser.name, now),
  );
}

export async function requestPayoutAction(
  productNo: string,
): Promise<ActionResult> {
  return run((now) => requestPayout(productNo, currentUser.name, now));
}

export async function completePayoutAction(
  productNo: string,
): Promise<ActionResult> {
  return run((now) => completePayout(productNo, currentUser.name, now));
}
