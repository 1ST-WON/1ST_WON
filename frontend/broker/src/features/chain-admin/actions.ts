import { mutate } from "@/shared/api/portal";
import type * as operations from "./operations";

export const createSecurityAction = mutate<
  typeof operations.createSecurityAction
>("features/chain-admin/actions/createSecurityAction");
export const registerChainAction = mutate<
  typeof operations.registerChainAction
>("features/chain-admin/actions/registerChainAction");
export const verifyInvestorAction = mutate<
  typeof operations.verifyInvestorAction
>("features/chain-admin/actions/verifyInvestorAction");
export const bindWalletAction = mutate<typeof operations.bindWalletAction>(
  "features/chain-admin/actions/bindWalletAction",
);
export const registerIdentityAction = mutate<
  typeof operations.registerIdentityAction
>("features/chain-admin/actions/registerIdentityAction");
