import { currentUser } from "@/features/portal/data";
import { SESSION_EXPIRED_MESSAGE, hasValidSession } from "@/shared/lib/auth";
import {
  ContractRuleError,
  completeSigning,
  createContract,
  requestChange,
  requestReview,
  saveMemo,
  updateTerms,
} from "./store";
import { MEMO_MAX, type ActionResult } from "./types";

const REASON_MAX = 500;

async function run(mutate: () => void): Promise<ActionResult> {
  if (!(await hasValidSession()))
    return { ok: false, message: SESSION_EXPIRED_MESSAGE };
  try {
    mutate();
  } catch (error) {
    if (error instanceof ContractRuleError)
      return { ok: false, message: error.message };
    throw error;
  }

  return { ok: true };
}

export async function createContractAction(
  requestId: string,
  companySharePercent: number,
): Promise<ActionResult> {
  return run(() => {
    createContract(requestId, companySharePercent, currentUser.name);
  });
}

export async function updateTermsAction(
  id: string,
  companySharePercent: number,
  purpose: string,
): Promise<ActionResult> {
  return run(() =>
    updateTerms(id, companySharePercent, purpose, currentUser.name),
  );
}

export async function requestReviewAction(id: string): Promise<ActionResult> {
  return run(() => requestReview(id, currentUser.name));
}

export async function completeSigningAction(id: string): Promise<ActionResult> {
  return run(() => completeSigning(id, currentUser.name));
}

export async function requestChangeAction(
  id: string,
  reason: string,
): Promise<ActionResult> {
  const trimmed = reason.trim();
  if (trimmed === "")
    return { ok: false, message: "변경 사유를 입력해 주세요." };
  if (trimmed.length > REASON_MAX)
    return {
      ok: false,
      message: `사유는 ${REASON_MAX}자 이내로 입력해 주세요.`,
    };
  return run(() => requestChange(id, trimmed, currentUser.name));
}

export async function saveContractMemoAction(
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
