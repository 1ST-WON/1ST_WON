import { useState } from "react";
import { FilterChips } from "@/features/home/components/StockList";
import { useCatalogOfferings } from "@/features/offering/hooks/offeringContext";
import { useTokenList } from "@/features/trading/hooks/useTokenList";
import { sectorMarks } from "@/features/trading/components/QuoteValue";
import { Icon } from "@/shared/components/Icon";
import {
  compareAmount,
  formatChangeRate,
  formatWon,
  percentage,
} from "@/shared/lib/money";
import "./token-ranking.css";

const filters = ["상승률", "하락률", "모집 달성률"];

export default function TokenRanking() {
  const [filter, setFilter] = useState("상승률");
  const { navigate, products } = useTokenList();
  const offerings = useCatalogOfferings();
  const showOfferings = filter === "모집 달성률";
  const rows = showOfferings
    ? offerings.map((offering) => {
        const value = percentage(offering.subscribed, offering.total);
        return {
          id: offering.id,
          path: `subscriptions/${offering.id}`,
          mark: sectorMarks[offering.category] ?? "🏭",
          name: offering.issuer,
          sub: offering.name,
          value,
          text: `${value}%`,
          note: offering.status,
        };
      })
    : products.map((product) => ({
        id: product.id,
        path: `products/${product.id}`,
        mark: sectorMarks[product.category] ?? "🏭",
        name: product.issuer,
        sub: product.name,
        value: product.rate,
        text: formatChangeRate(product.rate),
        note: formatWon(product.price),
      }));
  rows.sort((left, right) =>
    filter === "하락률"
      ? compareAmount(left.value, right.value)
      : compareAmount(right.value, left.value),
  );

  return (
    <section className="ranking-card" aria-labelledby="token-ranking-title">
      <div className="ranking-heading">
        <h1 id="token-ranking-title">투자계약증권 랭킹</h1>
      </div>
      <FilterChips
        items={filters}
        value={filter}
        onChange={setFilter}
        label="투자계약증권 랭킹 기준"
      />
      <ol className="stock-list ranked tr-list">
        {rows.map((row, index) => (
          <li key={row.id}>
            <button className="stock-row" onClick={() => navigate(row.path)}>
              <span className="rank">{index + 1}</span>
              <span className="tr-logo" aria-hidden="true">
                {row.mark}
              </span>
              <span className="stock-identity">
                <span className="stock-name">{row.name}</span>
                <span className="stock-code">{row.sub}</span>
              </span>
              <span className="stock-quote">
                <span
                  className={`stock-change ${showOfferings ? "tr-neutral" : row.value > BigInt(0) ? "up" : "down"}`}
                >
                  {row.text}
                </span>
                <span className="stock-price">{row.note}</span>
              </span>
            </button>
          </li>
        ))}
      </ol>
      <button className="ranking-more" onClick={() => navigate("tokenlist")}>
        투자계약증권 전체 보기 <Icon name="chevron" size={20} />
      </button>
    </section>
  );
}
