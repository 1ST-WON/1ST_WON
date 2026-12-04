import { SESSION_EXPIRED_MESSAGE, hasValidSession } from "@/shared/lib/auth";
import { currentUser } from "@/features/portal/data";
import {
  CompanyRuleError,
  approveCompany,
  rejectCompany,
  requestSupplement,
  saveMemo,
  setCheck,
} from "./store";
import { MEMO_MAX, isVerifyCheckId, type ActionResult } from "./types";

const REASON_MAX_LENGTH = 500;

function validateReason(reason: string, label: string): ActionResult | null {
  const trimmed = reason.trim();
  if (trimmed === "")
    return { ok: false, message: `${label}를 입력해 주세요.` };
  if (trimmed.length > REASON_MAX_LENGTH) {
    return {
      ok: false,
      message: `${label}는 ${REASON_MAX_LENGTH}자 이내로 입력해 주세요.`,
    };
  }
  return null;
}

async function run(mutate: () => void): Promise<ActionResult> {
  if (!(await hasValidSession()))
    return { ok: false, message: SESSION_EXPIRED_MESSAGE };
  try {
    mutate();
  } catch (error) {
    if (error instanceof CompanyRuleError)
      return { ok: false, message: error.message };
    throw error;
  }

  return { ok: true };
}

export async function approveCompanyAction(id: string): Promise<ActionResult> {
  return run(() => approveCompany(id, currentUser.name));
}

export async function rejectCompanyAction(
  id: string,
  reason: string,
): Promise<ActionResult> {
  const invalid = validateReason(reason, "반려 사유");
  if (invalid) return invalid;
  return run(() => rejectCompany(id, reason.trim(), currentUser.name));
}

export async function requestSupplementAction(
  id: string,
  reason: string,
): Promise<ActionResult> {
  const invalid = validateReason(reason, "보완 요청 사유");
  if (invalid) return invalid;
  return run(() => requestSupplement(id, reason.trim(), currentUser.name));
}

export async function saveMemoAction(
  id: string,
  memo: string,
): Promise<ActionResult> {
  if (memo.trim().length > MEMO_MAX) {
    return {
      ok: false,
      message: `검토 메모는 ${MEMO_MAX}자 이내로 입력해 주세요.`,
    };
  }
  return run(() => saveMemo(id, memo, currentUser.name));
}

export async function setCheckAction(
  id: string,
  checkId: string,
  done: boolean,
): Promise<ActionResult> {
  if (!isVerifyCheckId(checkId))
    return { ok: false, message: "알 수 없는 검토 항목입니다." };
  return run(() => setCheck(id, checkId, done, currentUser.name));
}
