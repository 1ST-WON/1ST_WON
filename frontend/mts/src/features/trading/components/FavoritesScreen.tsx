import { useState } from "react";
import { Icon } from "@/shared/components/Icon";
import { StockList } from "@/features/home/components/StockList";
import { domesticStocks, overseasStocks } from "@/features/home/mocks/stocks";
import { useTokenList } from "../hooks/useTokenList";
import { useCatalogOfferings } from "@/features/offering/hooks/offeringContext";
import CatalogRow from "./CatalogRow";
import type { CatalogItem } from "./CatalogRow";
import "./products.css";
import "./favorites-panel.css";

const FILTERS = ["전체", "전자증권", "투자계약증권"];
export default function FavoritesScreen() {
  const offerings = useCatalogOfferings();
  const {
    products,
    favorites,
    toggleFavorite,
    navigate,
    favoriteStocks,
    toggleFavoriteStock,
    selectStock,
  } = useTokenList();
  const [filter, setFilter] = useState("전체");
  const [query, setQuery] = useState("");
  const stocks = [...domesticStocks, ...overseasStocks].filter(
    (stock) =>
      favoriteStocks.includes(stock.id) &&
      (stock.name + stock.id)
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const catalog: CatalogItem[] = [
    ...offerings.map((item) => ({ ...item, kind: "offering" as const })),
    ...products.map((item) => ({ ...item, kind: "quote" as const })),
  ];
  const selected = catalog.filter((item) => favorites.includes(item.id));
  const rows = selected.filter((item) =>
    (item.issuer + item.name + item.id)
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  const showStocks = filter !== "투자계약증권",
    showTokens = filter !== "전자증권";
  return (
    <main className="products-page issuer-list">
      <div className="issue-heading">
        <h1>관심 증권</h1>
        <button className="small-action" onClick={() => navigate("tokens")}>
          전체 상품
        </button>
      </div>
      <label className="fav-search">
        <Icon name="search" size={22} />
        <input
          aria-label="관심 증권 검색"
          placeholder="관심 증권 검색"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      <div className="fav-chips" role="group" aria-label="분류">
        {FILTERS.map((f) => (
          <button
            key={f}
            aria-pressed={filter === f}
            onClick={() => setFilter(f)}
          >
            {f}
          </button>
        ))}
      </div>

      {showStocks && (
        <section className="fav-section" aria-labelledby="fav-stock-title">
          <div className="fav-head">
            <h2 id="fav-stock-title">
              전자증권 관심종목 <em>{stocks.length}</em>
            </h2>
            <button onClick={() => navigate("discover")}>
              종목 더 담기 <Icon name="chevron" size={13} />
            </button>
          </div>
          {stocks.length ? (
            <StockList
              stocks={stocks}
              onSelect={selectStock}
              favorites={favoriteStocks}
              onToggleFavorite={toggleFavoriteStock}
            />
          ) : (
            <div className="fav-empty">
              <strong>
                {favoriteStocks.length
                  ? "일치하는 종목이 없어요"
                  : "관심 종목을 담아보세요"}
              </strong>
              <p>
                {favoriteStocks.length
                  ? "검색어를 바꿔 보세요."
                  : "발견에서 종목의 하트를 누르면 이곳에 모여요."}
              </p>
              {!favoriteStocks.length && (
                <button onClick={() => navigate("discover")}>
                  종목 둘러보기
                </button>
              )}
            </div>
          )}
        </section>
      )}

      {showTokens && (
        <section className="fav-section" aria-labelledby="fav-token-title">
          <div className="fav-head">
            <h2 id="fav-token-title">
              투자계약증권 관심기업 <em>{selected.length}</em>
            </h2>
            <button onClick={() => navigate("tokenlist")}>
              사업 더 담기 <Icon name="chevron" size={13} />
            </button>
          </div>
          {!rows.length && (
            <div className="fav-empty">
              <strong>
                {selected.length
                  ? "일치하는 기업이 없어요"
                  : "관심 기업을 담아보세요"}
              </strong>
              <p>
                {selected.length
                  ? "검색어를 바꿔 보세요."
                  : "투자계약증권 목록에서 하트를 누르면 이곳에 모여요."}
              </p>
              {!selected.length && (
                <button onClick={() => navigate("tokenlist")}>
                  사업 둘러보기
                </button>
              )}
            </div>
          )}
          <ul className="tall-list fav-list">
            {rows.map((item) => (
              <CatalogRow
                key={item.id}
                item={item}
                favorite={true}
                favoriteList
                onOpen={() =>
                  navigate(
                    (item.kind === "quote" ? "products/" : "subscriptions/") +
                      item.id,
                  )
                }
                onFavorite={() => toggleFavorite(item.id)}
              />
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
