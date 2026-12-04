import { mutate } from "@/shared/api/portal";
import type * as operations from "./operations";

export const closeSubscriptionAction = mutate<
  typeof operations.closeSubscriptionAction
>("features/subscription-status/actions/closeSubscriptionAction");
