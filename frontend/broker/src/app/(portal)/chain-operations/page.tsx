import { Suspense } from "react";
import { ChainWorkspaceSkeleton } from "@/features/chain-admin/components/SecuritiesWorkspace";
import { OperationsWorkspace } from "@/features/chain-admin/components/OperationsWorkspace";

export default function OperationsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<ChainWorkspaceSkeleton />}>
      <OperationsWorkspace searchParams={searchParams} />
    </Suspense>
  );
}
