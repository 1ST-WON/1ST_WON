import { Suspense } from "react";
import {
  ReviewWorkspace,
  ReviewWorkspaceSkeleton,
} from "@/features/applications/components/ReviewWorkspace";

export default function ApplicationsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<ReviewWorkspaceSkeleton />}>
      <ReviewWorkspace searchParams={searchParams} />
    </Suspense>
  );
}
