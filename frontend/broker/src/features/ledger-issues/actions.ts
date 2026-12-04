import { mutate } from "@/shared/api/portal";
import type * as operations from "./operations";

export const checkOriginalAction = mutate<
  typeof operations.checkOriginalAction
>("features/ledger-issues/actions/checkOriginalAction");
export const retryIssueAction = mutate<typeof operations.retryIssueAction>(
  "features/ledger-issues/actions/retryIssueAction",
);
export const correctionAction = mutate<typeof operations.correctionAction>(
  "features/ledger-issues/actions/correctionAction",
);
