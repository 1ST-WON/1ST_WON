import { useOutletContext } from "react-router-dom";
import type { ProductQuote } from "../mocks/productQuotes";
import type { useOrderDemo } from "./useOrderDemo";
import type { RecentStock } from "@/features/home/mocks/stocks";

export type TokenListProps = {
  products: ProductQuote[];
  navigate: (page: string) => void;
  recentTokens: string[];
  removeRecent: (id: string) => void;
};

export type TradingContext = TokenListProps & {
  notify: (message: string) => void;
  asOf: number;
  favorites: string[];
  toggleFavorite: (id: string) => void;
  favoriteStocks: string[];
  toggleFavoriteStock: (id: string) => void;
  selectStock: (stock: { id: string; name: string }) => void;
  recentStocks: RecentStock[];
  removeRecentStock: (id: string) => void;
  backToList: () => void;
  orderDemo: ReturnType<typeof useOrderDemo>;
};

export function useTokenList() {
  return useOutletContext<TradingContext>();
}
