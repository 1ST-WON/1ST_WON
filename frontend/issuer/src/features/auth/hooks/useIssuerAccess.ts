import { useSyncExternalStore } from "react";
import {
  hasIssuerAccess,
  issuerAccessState,
  subscribeToIssuerAccess,
} from "@/shared/api/browser-auth";

export function useIssuerAccess() {
  return useSyncExternalStore(subscribeToIssuerAccess, hasIssuerAccess);
}

export function useIssuerAccessState() {
  return useSyncExternalStore(subscribeToIssuerAccess, issuerAccessState);
}
