import { mutate } from "@/shared/api/portal";
import type * as operations from "./operations";

export const updateDocumentStatusAction = mutate<
  typeof operations.updateDocumentStatusAction
>("features/applications/actions/updateDocumentStatusAction");
export const recordDocumentViewAction = mutate<
  typeof operations.recordDocumentViewAction
>("features/applications/actions/recordDocumentViewAction");
export const requestSupplementAction = mutate<
  typeof operations.requestSupplementAction
>("features/applications/actions/requestSupplementAction");
export const receiveApplicationAction = mutate<
  typeof operations.receiveApplicationAction
>("features/applications/actions/receiveApplicationAction");
export const confirmReviewAction = mutate<
  typeof operations.confirmReviewAction
>("features/applications/actions/confirmReviewAction");
export const rejectAction = mutate<typeof operations.rejectAction>(
  "features/applications/actions/rejectAction",
);
export const saveChecklistAction = mutate<
  typeof operations.saveChecklistAction
>("features/applications/actions/saveChecklistAction");
export const requestExternalValuationAction = mutate<
  typeof operations.requestExternalValuationAction
>("features/applications/actions/requestExternalValuationAction");
export const approveIpValuationAction = mutate<
  typeof operations.approveIpValuationAction
>("features/applications/actions/approveIpValuationAction");
export const returnIpValuationAction = mutate<
  typeof operations.returnIpValuationAction
>("features/applications/actions/returnIpValuationAction");
