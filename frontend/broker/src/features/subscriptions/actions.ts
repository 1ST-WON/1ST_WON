import { mutate } from "@/shared/api/portal";
import type * as operations from "./operations";

export const mockSubscribeAction = mutate<
  typeof operations.mockSubscribeAction
>("features/subscriptions/actions/mockSubscribeAction");
export const confirmClosingAction = mutate<
  typeof operations.confirmClosingAction
>("features/subscriptions/actions/confirmClosingAction");
export const runAllocationAction = mutate<
  typeof operations.runAllocationAction
>("features/subscriptions/actions/runAllocationAction");
export const confirmAllocationAction = mutate<
  typeof operations.confirmAllocationAction
>("features/subscriptions/actions/confirmAllocationAction");
export const processRefundsAction = mutate<
  typeof operations.processRefundsAction
>("features/subscriptions/actions/processRefundsAction");
