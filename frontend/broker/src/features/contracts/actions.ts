import { mutate } from "@/shared/api/portal";
import type * as operations from "./operations";

export const createContractAction = mutate<
  typeof operations.createContractAction
>("features/contracts/actions/createContractAction");
export const updateTermsAction = mutate<typeof operations.updateTermsAction>(
  "features/contracts/actions/updateTermsAction",
);
export const requestReviewAction = mutate<
  typeof operations.requestReviewAction
>("features/contracts/actions/requestReviewAction");
export const completeSigningAction = mutate<
  typeof operations.completeSigningAction
>("features/contracts/actions/completeSigningAction");
export const requestChangeAction = mutate<
  typeof operations.requestChangeAction
>("features/contracts/actions/requestChangeAction");
export const saveContractMemoAction = mutate<
  typeof operations.saveContractMemoAction
>("features/contracts/actions/saveContractMemoAction");
