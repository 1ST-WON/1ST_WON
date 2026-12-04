import { SESSION_EXPIRED_MESSAGE, hasValidSession } from "@/shared/lib/auth";
import { currentUser } from "@/features/portal/data";
import {
  RequestRuleError,
  linkContract,
  receiveRequest,
  rejectRequest,
  saveMemo,
} from "./store";
import { MEMO_MAX, type ActionResult } from "./types";

const REASON_MAX_LENGTH = 500;

async function run(mutate: () => void): Promise<ActionResult> {
  if (!(await hasValidSession()))
    return { ok: false, message: SESSION_EXPIRED_MESSAGE };
  try {
    mutate();
  } catch (error) {
    if (error instanceof RequestRuleError)
      return { ok: false, message: error.message };
    throw error;
  }

  return { ok: true };
}

export async function receiveRequestAction(id: string): Promise<ActionResult> {
  return run(() => receiveRequest(id, currentUser.name));
}

export async function linkContractAction(id: string): Promise<ActionResult> {
  return run(() => linkContract(id, currentUser.name));
}

export async function rejectRequestAction(
  id: string,
  reason: string,
): Promise<ActionResult> {
  const trimmed = reason.trim();
  if (trimmed === "")
    return { ok: false, message: "반려 사유를 입력해 주세요." };
  if (trimmed.length > REASON_MAX_LENGTH) {
    return {
      ok: false,
      message: `사유는 ${REASON_MAX_LENGTH}자 이내로 입력해 주세요.`,
    };
  }
  return run(() => rejectRequest(id, trimmed, currentUser.name));
}

export async function saveRequestMemoAction(
  id: string,
  memo: string,
): Promise<ActionResult> {
  if (memo.trim().length > MEMO_MAX) {
    return {
      ok: false,
      message: `담당자 메모는 ${MEMO_MAX}자 이내로 입력해 주세요.`,
    };
  }
  return run(() => saveMemo(id, memo, currentUser.name));
}
