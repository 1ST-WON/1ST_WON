import { Suspense } from "react";
import {
  DistWorkspaceSkeleton,
  ReportWorkspace,
} from "@/features/distribution/components/ReportPage";

export default function PerformancesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<DistWorkspaceSkeleton />}>
      <ReportWorkspace searchParams={searchParams} />
    </Suspense>
  );
}
