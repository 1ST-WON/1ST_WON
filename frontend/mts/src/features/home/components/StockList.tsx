import { Artwork } from "@/shared/components/Artwork";
import { Icon } from "@/shared/components/Icon";
import type { Stock } from "../mocks/stocks";

export type Market = "kr" | "us";

export function CountryToggle({
  value,
  onChange,
}: {
  value: Market;
  onChange: (value: Market) => void;
}) {
  return (
    <div className="country-toggle" role="group" aria-label="시장 선택">
      {(
        [
          ["kr", "국내"],
          ["us", "해외"],
        ] as const
      ).map(([id, label]) => (
        <button
          key={id}
          className={value === id ? "selected" : ""}
          aria-label={label}
          aria-pressed={value === id}
          onClick={() => onChange(id)}
        >
          <Artwork name={id} />
        </button>
      ))}
    </div>
  );
}

export function FilterChips({
  items,
  value,
  onChange,
  label,
}: {
  items: string[];
  value: string;
  onChange: (value: string) => void;
  label: string;
}) {
  return (
    <div className="filter-chips" role="group" aria-label={label}>
      {items.map((item) => (
        <button
          key={item}
          className={value === item ? "selected" : ""}
          aria-pressed={value === item}
          onClick={() => onChange(item)}
        >
          {item}
        </button>
      ))}
    </div>
  );
}

export function Change({ value }: { value: number }) {
  return (
    <span className={`stock-change ${value > 0 ? "up" : "down"}`}>
      {value > 0 ? "+" : ""}
      {value.toFixed(2)}%
    </span>
  );
}

export function StockList({
  stocks,
  onSelect,
  ranked = false,
  favorites = [],
  onToggleFavorite,
}: {
  stocks: Stock[];
  onSelect: (stock: Stock) => void;
  ranked?: boolean;
  favorites?: string[];
  onToggleFavorite?: (id: string) => void;
}) {
  return (
    <ol
      className={`stock-list${ranked ? " ranked" : ""}${onToggleFavorite ? " with-fav" : ""}`}
    >
      {stocks.map((stock, index) => (
        <li key={stock.id}>
          <button
            className="stock-row"
            onClick={() => onSelect(stock)}
            aria-label={`${stock.name}, ${stock.price}, ${stock.change}%`}
          >
            {ranked && <span className="rank">{index + 1}</span>}
            <Artwork name={stock.logo} className="stock-logo" />
            <span className="stock-identity">
              <span className="stock-name">{stock.name}</span>
              <span className="stock-code">{stock.id}</span>
            </span>
            <span className="stock-quote">
              <Change value={stock.change} />
              <span className="stock-price">{stock.price}</span>
            </span>
          </button>
          {onToggleFavorite && (
            <button
              className="stock-heart"
              aria-pressed={favorites.includes(stock.id)}
              aria-label={`${stock.name} 관심종목 ${favorites.includes(stock.id) ? "해제" : "추가"}`}
              onClick={() => onToggleFavorite(stock.id)}
            >
              <Icon name="heart" size={22} />
            </button>
          )}
        </li>
      ))}
    </ol>
  );
}
