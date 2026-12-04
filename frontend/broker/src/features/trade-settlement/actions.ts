import { mutate } from "@/shared/api/portal";
import type * as operations from "./operations";

export const prepareSettlementAction = mutate<
  typeof operations.prepareSettlementAction
>("features/trade-settlement/actions/prepareSettlementAction");
export const requestTransferAction = mutate<
  typeof operations.requestTransferAction
>("features/trade-settlement/actions/requestTransferAction");
export const finalizeTransferAction = mutate<
  typeof operations.finalizeTransferAction
>("features/trade-settlement/actions/finalizeTransferAction");
export const commitSettlementAction = mutate<
  typeof operations.commitSettlementAction
>("features/trade-settlement/actions/commitSettlementAction");
export const releaseHoldAction = mutate<typeof operations.releaseHoldAction>(
  "features/trade-settlement/actions/releaseHoldAction",
);
export const runReconAction = mutate<typeof operations.runReconAction>(
  "features/trade-settlement/actions/runReconAction",
);
