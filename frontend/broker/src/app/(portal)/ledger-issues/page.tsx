import { Suspense } from "react";
import {
  LedgerWorkspace,
  LedgerWorkspaceSkeleton,
} from "@/features/ledger-issues/components/LedgerPage";

export default function LedgerIssuesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<LedgerWorkspaceSkeleton />}>
      <LedgerWorkspace searchParams={searchParams} />
    </Suspense>
  );
}
