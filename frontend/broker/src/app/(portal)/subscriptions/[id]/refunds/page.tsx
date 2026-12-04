import { Suspense } from "react";
import { RefundView } from "@/features/subscriptions/components/RefundView";
import { SubscriptionViewSkeleton } from "@/features/subscriptions/components/SubscriptionHeader";

export default function RefundPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<SubscriptionViewSkeleton />}>
      <RefundView params={params} />
    </Suspense>
  );
}
