import { LiveOrderWorkspace } from "@/features/order-management/components/LiveOrderWorkspace";

export default function OrdersPage(_props: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <LiveOrderWorkspace />;
}
