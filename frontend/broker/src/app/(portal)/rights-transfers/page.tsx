import { Suspense } from "react";
import {
  TradeWorkspace,
  TradeWorkspaceSkeleton,
} from "@/features/trade-settlement/components/TradeWorkspace";

export default function RightsTransfersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<TradeWorkspaceSkeleton />}>
      <TradeWorkspace variant="transfer" searchParams={searchParams} />
    </Suspense>
  );
}
