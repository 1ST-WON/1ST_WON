import { currentUser } from "@/features/portal/data";
import { SESSION_EXPIRED_MESSAGE, hasValidSession } from "@/shared/lib/auth";
import {
  OfferingRuleError,
  approveRegistration,
  rejectRegistration,
  requestRegistration,
  startRegistrationProcessing,
} from "./store";
import { REASON_MAX, type ActionResult } from "./types";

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

  return { ok: true };
}

export async function requestRegistrationAction(
  productNo: string,
): Promise<ActionResult> {
  return run((now) => requestRegistration(productNo, currentUser.name, now));
}

export async function startRegistrationProcessingAction(
  productNo: string,
): Promise<ActionResult> {
  return run((now) => startRegistrationProcessing(productNo, now));
}

export async function approveRegistrationAction(
  productNo: string,
): Promise<ActionResult> {
  return run((now) => approveRegistration(productNo, now));
}

export async function rejectRegistrationAction(
  productNo: string,
  reason: string,
): Promise<ActionResult> {
  const trimmed = reason.trim();
  if (trimmed === "")
    return { ok: false, message: "실패 사유를 입력해 주세요." };
  if (trimmed.length > REASON_MAX)
    return {
      ok: false,
      message: `사유는 ${REASON_MAX}자 이내로 입력해 주세요.`,
    };
  return run((now) => rejectRegistration(productNo, trimmed, now));
}
