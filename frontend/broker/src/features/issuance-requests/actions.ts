import { mutate } from "@/shared/api/portal";
import type * as operations from "./operations";

export const receiveRequestAction = mutate<
  typeof operations.receiveRequestAction
>("features/issuance-requests/actions/receiveRequestAction");
export const linkContractAction = mutate<typeof operations.linkContractAction>(
  "features/issuance-requests/actions/linkContractAction",
);
export const rejectRequestAction = mutate<
  typeof operations.rejectRequestAction
>("features/issuance-requests/actions/rejectRequestAction");
export const saveRequestMemoAction = mutate<
  typeof operations.saveRequestMemoAction
>("features/issuance-requests/actions/saveRequestMemoAction");
