import { mutate } from "@/shared/api/portal";
import type * as operations from "./operations";

export const saveDraftAction = mutate<typeof operations.saveDraftAction>(
  "features/offering-terms/actions/saveDraftAction",
);
export const requestReviewAction = mutate<
  typeof operations.requestReviewAction
>("features/offering-terms/actions/requestReviewAction");
export const confirmConditionsAction = mutate<
  typeof operations.confirmConditionsAction
>("features/offering-terms/actions/confirmConditionsAction");
