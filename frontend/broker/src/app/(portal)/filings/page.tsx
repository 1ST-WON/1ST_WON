import { Suspense } from "react";
import {
  FilingWorkspace,
  FilingWorkspaceSkeleton,
} from "@/features/filings/components/FilingWorkspace";

export default function FilingsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<FilingWorkspaceSkeleton />}>
      <FilingWorkspace searchParams={searchParams} />
    </Suspense>
  );
}
