import MarketHome from "@/features/market/components/MarketHome";
import { useTokenList } from "@/features/trading/hooks/useTokenList";

export default function MarketHomePage() {
  return <MarketHome navigate={useTokenList().navigate} />;
}
