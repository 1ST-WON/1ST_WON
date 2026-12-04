import { currentUser } from "@/features/portal/data";
import { SESSION_EXPIRED_MESSAGE, hasValidSession } from "@/shared/lib/auth";
import {
  ChainAdminError,
  bindWallet,
  createSecurity,
  registerChain,
  registerIdentity,
  verifyInvestor,
} from "./store";
import type { ActionResult } from "./types";

type Values = Record<string, string>;

async function run(mutate: (nowIso: string) => void): Promise<ActionResult> {
  if (!(await hasValidSession()))
    return { ok: false, message: SESSION_EXPIRED_MESSAGE };
  try {
    mutate(new Date().toISOString());
  } catch (error) {
    if (error instanceof ChainAdminError)
      return { ok: false, message: error.message };
    throw error;
  }

  return { ok: true };
}

export async function createSecurityAction(
  productNo: string,
  values: Values,
): Promise<ActionResult> {
  return run((now) =>
    createSecurity(
      productNo,
      { securityCode: values.securityCode ?? "", name: values.name ?? "" },
      currentUser.name,
      now,
    ),
  );
}

export async function registerChainAction(
  productNo: string,
  values: Values,
): Promise<ActionResult> {
  return run((now) =>
    registerChain(
      productNo,
      {
        factorySalt: values.factorySalt ?? "",
        tokenAddress: values.tokenAddress ?? "",
        contractAddresses: values.contractAddresses ?? "",
        creationTxHash: values.creationTxHash ?? "",
        setupTxHashes: values.setupTxHashes ?? "",
      },
      currentUser.name,
      now,
    ),
  );
}

export async function verifyInvestorAction(
  productNo: string,
  accountNo: string,
  values: Values,
): Promise<ActionResult> {
  return run((now) =>
    verifyInvestor(
      productNo,
      accountNo,
      {
        outcome: values.outcome ?? "",
        verificationType: values.verificationType ?? "",
        expiresAt: values.expiresAt ?? "",
      },
      currentUser.name,
      now,
    ),
  );
}

export async function bindWalletAction(
  productNo: string,
  accountNo: string,
  values: Values,
): Promise<ActionResult> {
  return run((now) =>
    bindWallet(
      productNo,
      accountNo,
      { walletAddress: values.walletAddress ?? "" },
      currentUser.name,
      now,
    ),
  );
}

export async function registerIdentityAction(
  productNo: string,
  accountNo: string,
): Promise<ActionResult> {
  return run((now) =>
    registerIdentity(productNo, accountNo, currentUser.name, now),
  );
}
