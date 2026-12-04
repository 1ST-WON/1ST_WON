import { mutate } from "@/shared/api/portal";
import type * as operations from "./operations";

export const lockIssuanceManifestAction = mutate<
  typeof operations.lockIssuanceManifestAction
>("features/token-issuance/actions/lockIssuanceManifestAction");
export const registerOwnerApprovalAction = mutate<
  typeof operations.registerOwnerApprovalAction
>("features/token-issuance/actions/registerOwnerApprovalAction");
export const finalizeIssuanceAction = mutate<
  typeof operations.finalizeIssuanceAction
>("features/token-issuance/actions/finalizeIssuanceAction");
export const simulateIssuanceFailureAction = mutate<
  typeof operations.simulateIssuanceFailureAction
>("features/token-issuance/actions/simulateIssuanceFailureAction");
export const confirmIssuanceAction = mutate<
  typeof operations.confirmIssuanceAction
>("features/token-issuance/actions/confirmIssuanceAction");
