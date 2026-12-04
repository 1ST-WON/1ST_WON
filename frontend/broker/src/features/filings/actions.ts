import { mutate } from "@/shared/api/portal";
import type * as operations from "./operations";

export const submitFilingAction = mutate<typeof operations.submitFilingAction>(
  "features/filings/actions/submitFilingAction",
);
export const startReviewAction = mutate<typeof operations.startReviewAction>(
  "features/filings/actions/startReviewAction",
);
export const acceptFilingAction = mutate<typeof operations.acceptFilingAction>(
  "features/filings/actions/acceptFilingAction",
);
export const requestCorrectionAction = mutate<
  typeof operations.requestCorrectionAction
>("features/filings/actions/requestCorrectionAction");
export const registerEffectAction = mutate<
  typeof operations.registerEffectAction
>("features/filings/actions/registerEffectAction");
