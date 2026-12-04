import { mutate } from "@/shared/api/portal";
import type * as operations from "./operations";

export const saveOfferingTermsAction = mutate<
  typeof operations.saveOfferingTermsAction
>("features/products/actions/saveOfferingTermsAction");
export const saveJointVentureStructureAction = mutate<
  typeof operations.saveJointVentureStructureAction
>("features/products/actions/saveJointVentureStructureAction");
export const saveSubscriptionLimitAction = mutate<
  typeof operations.saveSubscriptionLimitAction
>("features/products/actions/saveSubscriptionLimitAction");
export const checkSubscriptionAction = mutate<
  typeof operations.checkSubscriptionAction
>("features/products/actions/checkSubscriptionAction");
