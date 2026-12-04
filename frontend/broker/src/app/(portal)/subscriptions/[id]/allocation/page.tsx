import { Suspense } from "react";
import { AllocationView } from "@/features/subscriptions/components/AllocationView";
import { SubscriptionViewSkeleton } from "@/features/subscriptions/components/SubscriptionHeader";

export default function AllocationPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<SubscriptionViewSkeleton />}>
      <AllocationView params={params} />
    </Suspense>
  );
}
