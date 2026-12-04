import { Suspense } from "react";
import { IssuanceView } from "@/features/issuance/components/IssuanceView";
import { OfferingViewSkeleton } from "@/features/offerings/components/OfferingHeader";

export default function IssuancePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<OfferingViewSkeleton />}>
      <IssuanceView params={params} />
    </Suspense>
  );
}
