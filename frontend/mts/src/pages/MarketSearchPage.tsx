import MarketPage from "@/features/market/components/MarketPage";
import { useTokenList } from "@/features/trading/hooks/useTokenList";

export default function MarketSearchPage({ overseas }: { overseas: boolean }) {
  return (
    <MarketPage
      key={String(overseas)}
      overseas={overseas}
      navigate={useTokenList().navigate}
    />
  );
}
