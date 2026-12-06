import { mutate } from "@/shared/api/portal";
import type * as operations from "./operations";

export const confirmConditionsAction = mutate<
  typeof operations.confirmConditionsAction
>("features/offering-terms/actions/confirmConditionsAction");
