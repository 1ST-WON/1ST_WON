import { Suspense } from "react";
import { ChainWorkspaceSkeleton } from "@/features/chain-admin/components/SecuritiesWorkspace";
import { InvestorsWorkspace } from "@/features/chain-admin/components/InvestorsWorkspace";

export default function Page() {
  return (
    <Suspense fallback={<ChainWorkspaceSkeleton />}>
      <InvestorsWorkspace />
    </Suspense>
  );
}
