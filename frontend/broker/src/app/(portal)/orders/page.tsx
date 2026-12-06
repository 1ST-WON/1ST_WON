import { Suspense } from "react";
import {
  OrderWorkspace,
  OrderWorkspaceSkeleton,
} from "@/features/order-management/components/OrderWorkspace";

export default function OrdersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<OrderWorkspaceSkeleton />}>
      <OrderWorkspace searchParams={searchParams} />
    </Suspense>
  );
}
