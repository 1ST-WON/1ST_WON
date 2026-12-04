import { currentUser } from "@/features/portal/data";
import { SESSION_EXPIRED_MESSAGE, hasValidSession } from "@/shared/lib/auth";
import {
  DistributionRuleError,
  confirmReport,
  createRound,
  executePayout,
  rejectReport,
  retryFailedPayouts,
  startReview,
} from "./store";
import type { ActionResult } from "./types";

async function run(mutate: (nowIso: string) => void): Promise<ActionResult> {
  if (!(await hasValidSession()))
    return { ok: false, message: SESSION_EXPIRED_MESSAGE };
  try {
    mutate(new Date().toISOString());
  } catch (error) {
    if (error instanceof DistributionRuleError)
      return { ok: false, message: error.message };
    throw error;
  }

  return { ok: true };
}

export async function startReviewAction(
  reportId: string,
): Promise<ActionResult> {
  return run((now) => startReview(reportId, currentUser.name, now));
}

export async function confirmReportAction(
  reportId: string,
): Promise<ActionResult> {
  return run((now) => confirmReport(reportId, currentUser.name, now));
}

export async function rejectReportAction(
  reportId: string,
  reason: string,
): Promise<ActionResult> {
  return run((now) => rejectReport(reportId, reason, currentUser.name, now));
}

export async function createRoundAction(
  reportId: string,
): Promise<ActionResult> {
  return run((now) => {
    createRound(reportId, currentUser.name, now);
  });
}

export async function executePayoutAction(
  roundId: string,
): Promise<ActionResult> {
  return run((now) => executePayout(roundId, currentUser.name, now));
}

export async function retryPayoutAction(
  roundId: string,
): Promise<ActionResult> {
  return run((now) => retryFailedPayouts(roundId, currentUser.name, now));
}
