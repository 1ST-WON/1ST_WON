import { Suspense } from "react";
import {
  ChainWorkspaceSkeleton,
  SecuritiesWorkspace,
} from "@/features/chain-admin/components/SecuritiesWorkspace";

export default function SecuritiesPage() {
  return (
    <Suspense fallback={<ChainWorkspaceSkeleton />}>
      <SecuritiesWorkspace />
    </Suspense>
  );
}
