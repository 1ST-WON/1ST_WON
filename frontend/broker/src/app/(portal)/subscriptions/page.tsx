import { Suspense } from "react";
import {
  StatusWorkspace,
  StatusWorkspaceSkeleton,
} from "@/features/subscription-status/components/StatusWorkspace";

export default function SubscriptionsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<StatusWorkspaceSkeleton />}>
      <StatusWorkspace searchParams={searchParams} />
    </Suspense>
  );
}
