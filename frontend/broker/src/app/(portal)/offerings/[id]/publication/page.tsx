import { Suspense } from "react";
import { PublicationView } from "@/features/offerings/components/PublicationView";
import { OfferingViewSkeleton } from "@/features/offerings/components/OfferingHeader";

export default function PublicationPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<OfferingViewSkeleton />}>
      <PublicationView params={params} />
    </Suspense>
  );
}
