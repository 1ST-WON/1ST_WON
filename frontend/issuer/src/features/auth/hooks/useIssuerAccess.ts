import { useSyncExternalStore } from "react";
import {
  hasIssuerAccess,
  subscribeToIssuerAccess,
} from "@/shared/api/browser-auth";

export function useIssuerAccess() {
  return useSyncExternalStore(subscribeToIssuerAccess, hasIssuerAccess);
}
