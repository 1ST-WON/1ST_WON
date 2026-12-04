import { currentUser } from "@/features/portal/data";
import { SESSION_EXPIRED_MESSAGE, hasValidSession } from "@/shared/lib/auth";
import { kstLocalInputToIso } from "@/shared/lib/datetime";
import {
  OfferingRuleError,
  cancel,
  completeReview,
  publish,
  savePublicInfo,
} from "./store";
import type { ActionResult } from "./types";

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
  // 공개하면 청약·배정 화면과 MTS 노출 정보가 바뀐다.

  return { ok: true };
}

export async function savePublicInfoAction(
  productNo: string,
  summary: string,
  riskNotice: string,
) {
  return run((now) =>
    savePublicInfo(productNo, { summary, riskNotice }, currentUser.name, now),
  );
}

export async function completeReviewAction(
  productNo: string,
  findings: string,
) {
  return run((now) =>
    completeReview(productNo, findings, currentUser.name, now),
  );
}

export async function publishAction(
  productNo: string,
  openLocal: string,
  closeLocal: string,
) {
  const openAt = kstLocalInputToIso(openLocal);
  const closeAt = kstLocalInputToIso(closeLocal);
  if (!openAt || !closeAt)
    return {
      ok: false,
      message: "청약 개시·마감 일시를 모두 입력해 주세요.",
    } as ActionResult;
  return run((now) =>
    publish(productNo, openAt, closeAt, currentUser.name, now),
  );
}

export async function cancelPublicationAction(productNo: string) {
  return run((now) => cancel(productNo, currentUser.name, now));
}
