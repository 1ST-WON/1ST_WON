import { Suspense } from "react";
import { ChainWorkspaceSkeleton } from "@/features/chain-admin/components/SecuritiesWorkspace";
import { SecuritiesWorkspace } from "@/features/chain-admin/components/SecuritiesWorkspace";

export default function SecuritiesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<ChainWorkspaceSkeleton />}>
      <SecuritiesWorkspace searchParams={searchParams} />
    </Suspense>
  );
}
