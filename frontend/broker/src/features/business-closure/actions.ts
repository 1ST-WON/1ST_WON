import { mutate } from "@/shared/api/portal";
import type * as operations from "./operations";

export const enterStandbyAction = mutate<typeof operations.enterStandbyAction>(
  "features/business-closure/actions/enterStandbyAction",
);
export const registerBurnApprovalAction = mutate<
  typeof operations.registerBurnApprovalAction
>("features/business-closure/actions/registerBurnApprovalAction");
export const reconcileClosureAction = mutate<
  typeof operations.reconcileClosureAction
>("features/business-closure/actions/reconcileClosureAction");
