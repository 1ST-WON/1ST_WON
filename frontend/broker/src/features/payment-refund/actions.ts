import { mutate } from "@/shared/api/portal";
import type * as operations from "./operations";

export const completeProcessingAction = mutate<
  typeof operations.completeProcessingAction
>("features/payment-refund/actions/completeProcessingAction");
