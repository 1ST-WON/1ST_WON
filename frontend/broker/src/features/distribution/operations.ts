import { currentUser } from "@/features/portal/data";
import { SESSION_EXPIRED_MESSAGE, hasValidSession } from "@/shared/lib/auth";
import {
  DistributionRuleError,
  approveReport,
  confirmRoundPayment,
  createRound,
  executePayout,
  rejectReport,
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

export async function approveReportAction(
  reportId: string,
): Promise<ActionResult> {
  return run((now) => approveReport(reportId, currentUser.name, now));
}

export async function rejectReportAction(
  reportId: string,
  reason: string,
): Promise<ActionResult> {
  return run((now) => rejectReport(reportId, reason, currentUser.name, now));
}

export async function createRoundAction(
  reportId: string,
  recordAt: string,
  distributableAmount: string,
): Promise<ActionResult> {
  return run((now) => {
    createRound(
      { reportId, recordAt, distributableAmount },
      currentUser.name,
      now,
    );
  });
}

export async function confirmRoundPaymentAction(
  roundId: string,
  expectedVersion: number,
): Promise<ActionResult> {
  return run((now) =>
    confirmRoundPayment(roundId, expectedVersion, currentUser.name, now),
  );
}

export async function executePayoutAction(
  roundId: string,
  payoutRequestId: string,
): Promise<ActionResult> {
  return run((now) =>
    executePayout(roundId, payoutRequestId, currentUser.name, now),
  );
}
