import { Suspense } from "react";
import {
  ListingWorkspace,
  ListingWorkspaceSkeleton,
} from "@/features/listing-support/components/ListingWorkspace";

export default function ListingsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<ListingWorkspaceSkeleton />}>
      <ListingWorkspace searchParams={searchParams} />
    </Suspense>
  );
}
