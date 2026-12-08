import { useEffect, useState } from "react";
import {
  Outlet,
  useLocation,
  useNavigate,
  useOutletContext,
} from "react-router-dom";
import type { MtsOutletContext } from "@/shared/components/MtsLayout";
import {
  domesticStocks,
  initialRecentStocks,
} from "@/features/home/mocks/stocks";
import type { TradingContext } from "../hooks/useTokenList";
import { useOrderDemo } from "../hooks/useOrderDemo";
import { mockQuotes, quoteInterval } from "../mocks/productQuotes";

const listPaths = [
  "/issuers",
  "/tokens",
  "/tokenlist",
  "/favorites",
  "/discover",
  "/assets",
];

function quoteTime() {
  return Math.floor(Date.now() / quoteInterval) * quoteInterval;
}

export default function TradingLayout() {
  const { navigate, notify } = useOutletContext<MtsOutletContext>();
  const router = useNavigate();
  const location = useLocation();
  const [asOf, setAsOf] = useState(quoteTime);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [favoriteStocks, setFavoriteStocks] = useState<string[]>([]);
  const [recentStocks, setRecentStocks] = useState(initialRecentStocks);
  const [recentTokens, setRecentTokens] = useState(["WC202", "WC303"]);
  const orderDemo = useOrderDemo();

  useEffect(() => {
    const timer = window.setInterval(() => setAsOf(quoteTime()), quoteInterval);
    return () => window.clearInterval(timer);
  }, []);

  function go(page: string) {
    if (page.startsWith("products/")) {
      const id = page.slice("products/".length);
      setRecentTokens((ids) =>
        [id, ...ids.filter((saved) => saved !== id)].slice(0, 10),
      );
      void router(`/${page}`, {
        state: { fromTradingList: listPaths.includes(location.pathname) },
      });
    } else {
      navigate(page);
    }
  }

  function backToList() {
    if (location.state?.fromTradingList === true) {
      void router(-1);
    } else {
      void router("/tokens", { replace: true });
    }
  }

  const context: TradingContext = {
    navigate: go,
    notify,
    asOf,
    products: mockQuotes(asOf),
    recentTokens,
    removeRecent: (id) =>
      setRecentTokens((ids) => ids.filter((saved) => saved !== id)),
    favorites,
    favoriteStocks,
    recentStocks,
    removeRecentStock: (id) =>
      setRecentStocks((stocks) => stocks.filter((stock) => stock.id !== id)),
    toggleFavoriteStock: (id) =>
      setFavoriteStocks((ids) =>
        ids.includes(id) ? ids.filter((saved) => saved !== id) : [...ids, id],
      ),
    selectStock: (stock) => {
      if (stock.id === "005930") {
        const quote = domesticStocks.find((item) => item.id === stock.id);
        if (quote)
          setRecentStocks((current) => [
            { id: quote.id, name: quote.name, change: quote.change },
            ...current.filter((item) => item.id !== quote.id),
          ]);
        navigate("samsung");
      } else notify(`${stock.name} 상세 화면은 준비 중이에요.`);
    },
    toggleFavorite: (id) =>
      setFavorites((ids) =>
        ids.includes(id) ? ids.filter((saved) => saved !== id) : [...ids, id],
      ),
    backToList,
    orderDemo,
  };

  return <Outlet context={context} />;
}
