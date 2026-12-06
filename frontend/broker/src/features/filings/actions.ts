import { mutate } from "@/shared/api/portal";
import type * as operations from "./operations";

export const submitFilingAction = mutate<typeof operations.submitFilingAction>(
  "features/filings/actions/submitFilingAction",
);
