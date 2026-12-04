import { mutate } from "@/shared/api/portal";
import type * as operations from "./operations";

export const saveFilingDraftAction = mutate<
  typeof operations.saveFilingDraftAction
>("features/offerings/actions/saveFilingDraftAction");
export const submitFilingAction = mutate<typeof operations.submitFilingAction>(
  "features/offerings/actions/submitFilingAction",
);
export const mockFilingResponseAction = mutate<
  typeof operations.mockFilingResponseAction
>("features/offerings/actions/mockFilingResponseAction");
export const registerProspectusAction = mutate<
  typeof operations.registerProspectusAction
>("features/offerings/actions/registerProspectusAction");
export const recordDueDiligenceAction = mutate<
  typeof operations.recordDueDiligenceAction
>("features/offerings/actions/recordDueDiligenceAction");
export const schedulePublicationAction = mutate<
  typeof operations.schedulePublicationAction
>("features/offerings/actions/schedulePublicationAction");
export const cancelPublicationAction = mutate<
  typeof operations.cancelPublicationAction
>("features/offerings/actions/cancelPublicationAction");
