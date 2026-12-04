import { mutate } from "@/shared/api/portal";
import type * as operations from "./operations";

export const requestIssuanceAction = mutate<
  typeof operations.requestIssuanceAction
>("features/issuance/actions/requestIssuanceAction");
export const mockKostoAction = mutate<typeof operations.mockKostoAction>(
  "features/issuance/actions/mockKostoAction",
);
export const mockDepositoryAction = mutate<
  typeof operations.mockDepositoryAction
>("features/issuance/actions/mockDepositoryAction");
