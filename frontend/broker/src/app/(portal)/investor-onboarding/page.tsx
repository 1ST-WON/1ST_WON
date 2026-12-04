import { Suspense } from "react";
import { ChainWorkspaceSkeleton } from "@/features/chain-admin/components/SecuritiesWorkspace";
import { InvestorsWorkspace } from "@/features/chain-admin/components/InvestorsWorkspace";

export default function InvestorsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<ChainWorkspaceSkeleton />}>
      <InvestorsWorkspace searchParams={searchParams} />
    </Suspense>
  );
}
