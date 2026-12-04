import { mutate } from "@/shared/api/portal";
import type * as operations from "./operations";

export const registerPlanAction = mutate<typeof operations.registerPlanAction>(
  "features/payout/actions/registerPlanAction",
);
export const requestPayoutAction = mutate<
  typeof operations.requestPayoutAction
>("features/payout/actions/requestPayoutAction");
export const completePayoutAction = mutate<
  typeof operations.completePayoutAction
>("features/payout/actions/completePayoutAction");
