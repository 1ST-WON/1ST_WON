import { Suspense } from "react";
import {
  ClosureWorkspace,
  ClosureWorkspaceSkeleton,
} from "@/features/business-closure/components/ClosurePage";

export default function ClosuresPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<ClosureWorkspaceSkeleton />}>
      <ClosureWorkspace searchParams={searchParams} />
    </Suspense>
  );
}
