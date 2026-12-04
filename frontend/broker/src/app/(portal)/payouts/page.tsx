import { Suspense } from "react";
import {
  PayWorkspace,
  PayWorkspaceSkeleton,
} from "@/features/payout/components/PayWorkspace";

export default function PayoutsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<PayWorkspaceSkeleton />}>
      <PayWorkspace searchParams={searchParams} />
    </Suspense>
  );
}
