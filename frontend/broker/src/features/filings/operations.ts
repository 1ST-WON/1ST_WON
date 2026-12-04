import { currentUser } from "@/features/portal/data";
import { SESSION_EXPIRED_MESSAGE, hasValidSession } from "@/shared/lib/auth";
import {
  OfferingRuleError,
  acceptFiling,
  registerEffect,
  requestCorrection,
  startReview,
  submit,
} from "./store";
import { MEMO_MAX, REASON_MAX, type ActionResult } from "./types";

async function run(mutate: (nowIso: string) => void): Promise<ActionResult> {
  if (!(await hasValidSession()))
    return { ok: false, message: SESSION_EXPIRED_MESSAGE };
  try {
    mutate(new Date().toISOString());
  } catch (error) {
    if (error instanceof OfferingRuleError)
      return { ok: false, message: error.message };
    throw error;
  }
  // 효력이 발생하면 공모 상품 공개 요건이 바뀐다.

  return { ok: true };
}

export async function submitFilingAction(
  productNo: string,
  memo: string,
): Promise<ActionResult> {
  if (memo.trim().length > MEMO_MAX)
    return {
      ok: false,
      message: `제출 메모는 ${MEMO_MAX}자 이내로 입력해 주세요.`,
    };
  return run((now) => submit(productNo, memo, currentUser.name, now));
}

export async function startReviewAction(
  productNo: string,
): Promise<ActionResult> {
  return run((now) => startReview(productNo, currentUser.name, now));
}

export async function acceptFilingAction(
  productNo: string,
): Promise<ActionResult> {
  return run((now) => acceptFiling(productNo, now));
}

export async function requestCorrectionAction(
  productNo: string,
  reason: string,
): Promise<ActionResult> {
  const trimmed = reason.trim();
  if (trimmed === "")
    return { ok: false, message: "보완 요청 사유를 입력해 주세요." };
  if (trimmed.length > REASON_MAX)
    return {
      ok: false,
      message: `사유는 ${REASON_MAX}자 이내로 입력해 주세요.`,
    };
  return run((now) => requestCorrection(productNo, trimmed, now));
}

export async function registerEffectAction(
  productNo: string,
): Promise<ActionResult> {
  return run((now) => registerEffect(productNo, now));
}
