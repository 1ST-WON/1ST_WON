import { Suspense } from "react";
import { DistWorkspaceSkeleton } from "@/features/distribution/components/ReportPage";
import { RoundWorkspace } from "@/features/distribution/components/RoundPages";

export default function DistributionSettlementsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<DistWorkspaceSkeleton />}>
      <RoundWorkspace view="settlement" searchParams={searchParams} />
    </Suspense>
  );
}
