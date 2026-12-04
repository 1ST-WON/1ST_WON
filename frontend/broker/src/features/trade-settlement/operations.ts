import { currentUser } from "@/features/portal/data";
import { SESSION_EXPIRED_MESSAGE, hasValidSession } from "@/shared/lib/auth";
import {
  SettlementRuleError,
  commitSettlement,
  finalizeTransfer,
  prepareSettlement,
  releaseHold,
  requestTransfer,
  runRecon,
  type StepResult,
} from "./store";
import type { ActionResult } from "./types";

async function run(
  mutate: (nowIso: string) => StepResult | void,
): Promise<ActionResult> {
  if (!(await hasValidSession()))
    return { ok: false, message: SESSION_EXPIRED_MESSAGE };
  let held: string | undefined;
  try {
    held = mutate(new Date().toISOString())?.held;
  } catch (error) {
    if (error instanceof SettlementRuleError)
      return { ok: false, message: error.message };
    throw error;
  }

  // 보류는 처리가 끝난 것이 아니므로 완료처럼 보이지 않게 실패 메시지로 알린다. 화면은 이미 보류 상태로 바뀌어 있다.
  return held
    ? { ok: false, message: `보류 처리되었습니다. ${held}` }
    : { ok: true };
}

export async function prepareSettlementAction(
  tradeId: string,
): Promise<ActionResult> {
  return run((now) => prepareSettlement(tradeId, currentUser.name, now));
}

export async function requestTransferAction(
  tradeId: string,
): Promise<ActionResult> {
  return run((now) => requestTransfer(tradeId, currentUser.name, now));
}

export async function finalizeTransferAction(
  tradeId: string,
): Promise<ActionResult> {
  return run((now) => finalizeTransfer(tradeId, currentUser.name, now));
}

export async function commitSettlementAction(
  tradeId: string,
): Promise<ActionResult> {
  return run((now) => commitSettlement(tradeId, currentUser.name, now));
}

export async function releaseHoldAction(
  tradeId: string,
): Promise<ActionResult> {
  return run((now) => releaseHold(tradeId, currentUser.name, now));
}

export async function runReconAction(
  listingCode: string,
): Promise<ActionResult> {
  return run((now) => {
    runRecon(listingCode, currentUser.name, now);
  });
}
