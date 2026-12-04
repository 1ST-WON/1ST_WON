import { mutate } from "@/shared/api/portal";
import type * as operations from "./operations";

export const restrictTradingAction = mutate<
  typeof operations.restrictTradingAction
>("features/listing-support/actions/restrictTradingAction");
export const resumeTradingAction = mutate<
  typeof operations.resumeTradingAction
>("features/listing-support/actions/resumeTradingAction");
export const activateTradingAction = mutate<
  typeof operations.activateTradingAction
>("features/listing-support/actions/activateTradingAction");
