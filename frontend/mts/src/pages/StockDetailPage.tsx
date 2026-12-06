import { useLocation, useNavigate } from "react-router-dom";
import StockDetail from "@/features/market/components/StockDetail";
import { useTokenList } from "@/features/trading/hooks/useTokenList";

export default function StockDetailPage() {
  const router = useNavigate();
  const { state } = useLocation();
  const { notify, favoriteStocks, toggleFavoriteStock } = useTokenList();
  const onBack = () => {
    if (state?.fromStockPage === true) void router(-1);
    else void router("/discover", { replace: true });
  };
  return (
    <StockDetail
      notify={notify}
      onBack={onBack}
      favorite={favoriteStocks.includes("005930")}
      toggleFavorite={() => toggleFavoriteStock("005930")}
    />
  );
}
