import { Suspense } from "react";
import {
  AllocWorkspace,
  AllocWorkspaceSkeleton,
} from "@/features/allocation-mgmt/components/AllocWorkspace";

export default function AllocationsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<AllocWorkspaceSkeleton />}>
      <AllocWorkspace searchParams={searchParams} />
    </Suspense>
  );
}
