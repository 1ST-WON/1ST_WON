import { Suspense } from "react";
import { FilingView } from "@/features/offerings/components/FilingView";
import { OfferingViewSkeleton } from "@/features/offerings/components/OfferingHeader";

export default function FilingPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<OfferingViewSkeleton />}>
      <FilingView params={params} />
    </Suspense>
  );
}
