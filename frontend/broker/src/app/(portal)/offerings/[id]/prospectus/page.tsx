import { Suspense } from "react";
import { ProspectusView } from "@/features/offerings/components/ProspectusView";
import { OfferingViewSkeleton } from "@/features/offerings/components/OfferingHeader";

export default function ProspectusPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<OfferingViewSkeleton />}>
      <ProspectusView params={params} />
    </Suspense>
  );
}
