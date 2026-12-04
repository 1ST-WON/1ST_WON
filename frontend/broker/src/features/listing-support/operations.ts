import { currentUser } from "@/features/portal/data";
import { SESSION_EXPIRED_MESSAGE, hasValidSession } from "@/shared/lib/auth";
import {
  ListingRuleError,
  activateTrading,
  restrictTrading,
  resumeTrading,
} from "./store";
import type { ActionResult } from "./types";

async function run(mutate: (nowIso: string) => void): Promise<ActionResult> {
  if (!(await hasValidSession()))
    return { ok: false, message: SESSION_EXPIRED_MESSAGE };
  try {
    mutate(new Date().toISOString());
  } catch (error) {
    if (error instanceof ListingRuleError)
      return { ok: false, message: error.message };
    throw error;
  }

  return { ok: true };
}

export async function restrictTradingAction(
  code: string,
  reason: string,
  expectedVersion: number,
): Promise<ActionResult> {
  return run((now) =>
    restrictTrading(code, reason, currentUser.name, now, expectedVersion),
  );
}

export async function resumeTradingAction(
  code: string,
  reason: string,
  expectedVersion: number,
): Promise<ActionResult> {
  return run((now) =>
    resumeTrading(code, reason, currentUser.name, now, expectedVersion),
  );
}

export async function activateTradingAction(
  code: string,
  supportReference: string,
  expectedVersion: number,
): Promise<ActionResult> {
  return run((now) =>
    activateTrading(
      code,
      supportReference,
      currentUser.name,
      now,
      expectedVersion,
    ),
  );
}
