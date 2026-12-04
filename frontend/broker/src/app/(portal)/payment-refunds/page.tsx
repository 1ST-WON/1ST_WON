import { Suspense } from "react";
import {
  PrWorkspace,
  PrWorkspaceSkeleton,
} from "@/features/payment-refund/components/PrWorkspace";

export default function PaymentRefundsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<PrWorkspaceSkeleton />}>
      <PrWorkspace searchParams={searchParams} />
    </Suspense>
  );
}
