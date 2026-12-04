import { Suspense } from "react";
import {
  PublishWorkspace,
  PublishWorkspaceSkeleton,
} from "@/features/offering-publish/components/PublishWorkspace";

export default function OfferingsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<PublishWorkspaceSkeleton />}>
      <PublishWorkspace searchParams={searchParams} />
    </Suspense>
  );
}
