import { mutate } from "@/shared/api/portal";
import type * as operations from "./operations";

export const startReviewAction = mutate<typeof operations.startReviewAction>(
  "features/distribution/actions/startReviewAction",
);
export const confirmReportAction = mutate<
  typeof operations.confirmReportAction
>("features/distribution/actions/confirmReportAction");
export const rejectReportAction = mutate<typeof operations.rejectReportAction>(
  "features/distribution/actions/rejectReportAction",
);
export const createRoundAction = mutate<typeof operations.createRoundAction>(
  "features/distribution/actions/createRoundAction",
);
export const executePayoutAction = mutate<
  typeof operations.executePayoutAction
>("features/distribution/actions/executePayoutAction");
export const retryPayoutAction = mutate<typeof operations.retryPayoutAction>(
  "features/distribution/actions/retryPayoutAction",
);
