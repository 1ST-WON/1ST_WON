import { currentUser } from "@/features/portal/data";
import { SESSION_EXPIRED_MESSAGE, hasValidSession } from "@/shared/lib/auth";
import {
  TermsRuleError,
  confirmConditions,
  requestReview,
  saveDraft,
} from "./store";
import type { ActionResult, TermsDraft } from "./types";

async function run(mutate: () => void): Promise<ActionResult> {
  if (!(await hasValidSession()))
    return { ok: false, message: SESSION_EXPIRED_MESSAGE };
  try {
    mutate();
  } catch (error) {
    if (error instanceof TermsRuleError)
      return { ok: false, message: error.message };
    throw error;
  }
  // 확정하면 청약·공모 단계 화면이 읽는 상품 설정도 바뀐다.

  return { ok: true };
}

export async function saveDraftAction(
  productNo: string,
  draft: TermsDraft,
): Promise<ActionResult> {
  return run(() => saveDraft(productNo, draft, currentUser.name));
}

export async function requestReviewAction(
  productNo: string,
): Promise<ActionResult> {
  return run(() => requestReview(productNo, currentUser.name));
}

export async function confirmConditionsAction(
  productNo: string,
): Promise<ActionResult> {
  return run(() => confirmConditions(productNo, currentUser.name));
}
