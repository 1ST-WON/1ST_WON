import { SESSION_EXPIRED_MESSAGE, hasValidSession } from "@/shared/lib/auth";
import { getOffering } from "@/features/offerings/store";
import { currentUser } from "@/features/portal/data";
import {
  SubscriptionRuleError,
  confirmAllocation,
  confirmClosing,
  confirmProspectus,
  processRefunds,
  runAllocation,
  subscribe,
} from "./store";
import type { ActionResult } from "./types";

async function run(id: string, mutate: () => void): Promise<ActionResult> {
  if (!(await hasValidSession()))
    return { ok: false, message: SESSION_EXPIRED_MESSAGE };
  try {
    mutate();
  } catch (error) {
    if (error instanceof SubscriptionRuleError)
      return { ok: false, message: error.message };
    throw error;
  }

  return { ok: true };
}

/** 포털의 모의 청약(시연용). MTS 청약 API와 같은 접수 규칙을 쓴다. */
export async function mockSubscribeAction(
  id: string,
  input: {
    investorId: string;
    investorName: string;
    investorType: "INDIVIDUAL" | "CORPORATE";
    units: string;
    idempotencyKey: string;
  },
): Promise<ActionResult> {
  if (!(await hasValidSession()))
    return { ok: false, message: SESSION_EXPIRED_MESSAGE };
  const investorId = String(input.investorId ?? "")
    .trim()
    .toUpperCase();
  // 모의 청약은 MTS처럼 현재 투자설명서를 확인한 뒤 청약한다.
  const version = getOffering(id)?.record.prospectus?.version;
  if (version !== undefined) confirmProspectus(id, { investorId, version });
  const result = subscribe(id, {
    investorId,
    investorName: String(input.investorName ?? ""),
    investorType:
      input.investorType === "CORPORATE" ? "CORPORATE" : "INDIVIDUAL",
    units: String(input.units ?? ""),
    idempotencyKey: String(input.idempotencyKey ?? ""),
  });
  if (!result.ok) return { ok: false, message: result.message };

  return { ok: true };
}

export async function confirmClosingAction(id: string): Promise<ActionResult> {
  return run(id, () => confirmClosing(id, currentUser.name));
}

export async function runAllocationAction(id: string): Promise<ActionResult> {
  return run(id, () => runAllocation(id, currentUser.name));
}

export async function confirmAllocationAction(
  id: string,
): Promise<ActionResult> {
  return run(id, () => confirmAllocation(id, currentUser.name));
}

export async function processRefundsAction(id: string): Promise<ActionResult> {
  return run(id, () => {
    processRefunds(id, currentUser.name);
  });
}
