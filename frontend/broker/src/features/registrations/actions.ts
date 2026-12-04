import { mutate } from "@/shared/api/portal";
import type * as operations from "./operations";

export const requestRegistrationAction = mutate<
  typeof operations.requestRegistrationAction
>("features/registrations/actions/requestRegistrationAction");
export const startRegistrationProcessingAction = mutate<
  typeof operations.startRegistrationProcessingAction
>("features/registrations/actions/startRegistrationProcessingAction");
export const approveRegistrationAction = mutate<
  typeof operations.approveRegistrationAction
>("features/registrations/actions/approveRegistrationAction");
export const rejectRegistrationAction = mutate<
  typeof operations.rejectRegistrationAction
>("features/registrations/actions/rejectRegistrationAction");
