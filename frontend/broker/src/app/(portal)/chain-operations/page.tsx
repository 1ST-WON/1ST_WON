import { Suspense } from "react";
import { ChainWorkspaceSkeleton } from "@/features/chain-admin/components/SecuritiesWorkspace";
import { OperationsWorkspace } from "@/features/chain-admin/components/OperationsWorkspace";

export default function Page() {
  return (
    <Suspense fallback={<ChainWorkspaceSkeleton />}>
      <OperationsWorkspace />
    </Suspense>
  );
}
