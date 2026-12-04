import { currentUser } from "@/features/portal/data";
import { SESSION_EXPIRED_MESSAGE, hasValidSession } from "@/shared/lib/auth";
import { SubscriptionRuleError, completeProcessing } from "./store";
import type { ActionResult } from "./types";

export async function completeProcessingAction(
  productNo: string,
): Promise<ActionResult> {
  if (!(await hasValidSession()))
    return { ok: false, message: SESSION_EXPIRED_MESSAGE };
  try {
    completeProcessing(productNo, currentUser.name, new Date().toISOString());
  } catch (error) {
    if (error instanceof SubscriptionRuleError)
      return { ok: false, message: error.message };
    throw error;
  }

  return { ok: true };
}
