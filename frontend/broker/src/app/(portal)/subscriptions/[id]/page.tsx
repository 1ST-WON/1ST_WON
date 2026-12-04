import { Suspense } from "react";
import { StatusView } from "@/features/subscriptions/components/StatusView";
import { SubscriptionViewSkeleton } from "@/features/subscriptions/components/SubscriptionHeader";

export default function SubscriptionStatusPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<SubscriptionViewSkeleton />}>
      <StatusView params={params} />
    </Suspense>
  );
}
