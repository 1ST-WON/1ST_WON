import { mutate } from "@/shared/api/portal";
import type * as operations from "./operations";

export const approveCompanyAction = mutate<
  typeof operations.approveCompanyAction
>("features/companies/actions/approveCompanyAction");
export const rejectCompanyAction = mutate<
  typeof operations.rejectCompanyAction
>("features/companies/actions/rejectCompanyAction");
export const requestSupplementAction = mutate<
  typeof operations.requestSupplementAction
>("features/companies/actions/requestSupplementAction");
export const saveMemoAction = mutate<typeof operations.saveMemoAction>(
  "features/companies/actions/saveMemoAction",
);
export const setCheckAction = mutate<typeof operations.setCheckAction>(
  "features/companies/actions/setCheckAction",
);
