import { Suspense } from "react";
import {
  SecuritiesWorkspace,
  SecuritiesWorkspaceSkeleton,
} from "@/features/rights-ledger/components/SecuritiesPage";

export default function SecuritiesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<SecuritiesWorkspaceSkeleton />}>
      <SecuritiesWorkspace searchParams={searchParams} />
    </Suspense>
  );
}
