import { mutate } from "@/shared/api/portal";
import type * as operations from "./operations";

export const executeAllocationAction = mutate<
  typeof operations.executeAllocationAction
>("features/allocation-mgmt/actions/executeAllocationAction");
export const finalizeAllocationAction = mutate<
  typeof operations.finalizeAllocationAction
>("features/allocation-mgmt/actions/finalizeAllocationAction");
