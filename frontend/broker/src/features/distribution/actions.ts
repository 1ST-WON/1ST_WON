import { mutate } from "@/shared/api/portal";
import type * as operations from "./operations";

export const approveReportAction = mutate<
  typeof operations.approveReportAction
>("features/distribution/actions/approveReportAction");
export const rejectReportAction = mutate<typeof operations.rejectReportAction>(
  "features/distribution/actions/rejectReportAction",
);
export const createRoundAction = mutate<typeof operations.createRoundAction>(
  "features/distribution/actions/createRoundAction",
);
export const confirmRoundPaymentAction = mutate<
  typeof operations.confirmRoundPaymentAction
>("features/distribution/actions/confirmRoundPaymentAction");
export const executePayoutAction = mutate<
  typeof operations.executePayoutAction
>("features/distribution/actions/executePayoutAction");
