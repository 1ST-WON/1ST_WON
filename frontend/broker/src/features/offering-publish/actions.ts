import { mutate } from "@/shared/api/portal";
import type * as operations from "./operations";

export const savePublicInfoAction = mutate<
  typeof operations.savePublicInfoAction
>("features/offering-publish/actions/savePublicInfoAction");
export const completeReviewAction = mutate<
  typeof operations.completeReviewAction
>("features/offering-publish/actions/completeReviewAction");
export const publishAction = mutate<typeof operations.publishAction>(
  "features/offering-publish/actions/publishAction",
);
export const cancelPublicationAction = mutate<
  typeof operations.cancelPublicationAction
>("features/offering-publish/actions/cancelPublicationAction");
