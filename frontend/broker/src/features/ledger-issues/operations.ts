import { currentUser } from "@/features/portal/data";
import { SESSION_EXPIRED_MESSAGE, hasValidSession } from "@/shared/lib/auth";
import type { ActionResult } from "@/features/applications/types";
import {
  LedgerIssueError,
  applyCorrection,
  checkOriginal,
  retryIssue,
} from "./store";

async function run(
  mutate: (nowIso: string) => { held?: string } | void,
): Promise<ActionResult> {
  if (!(await hasValidSession()))
    return { ok: false, message: SESSION_EXPIRED_MESSAGE };
  let held: string | undefined;
  try {
    held = mutate(new Date().toISOString())?.held;
  } catch (error) {
    if (error instanceof LedgerIssueError)
      return { ok: false, message: error.message };
    if (error instanceof Error && "code" in error)
      return { ok: false, message: error.message };
    throw error;
  }

  return held
    ? { ok: false, message: `재처리에 실패해 미처리로 남았습니다. ${held}` }
    : { ok: true };
}

export async function checkOriginalAction(
  issueId: string,
): Promise<ActionResult> {
  return run((now) => checkOriginal(issueId, currentUser.name, now));
}

export async function retryIssueAction(issueId: string): Promise<ActionResult> {
  return run((now) => retryIssue(issueId, currentUser.name, now));
}

export async function correctionAction(
  issueId: string,
  basis: string,
): Promise<ActionResult> {
  return run((now) => applyCorrection(issueId, basis, currentUser.name, now));
}
