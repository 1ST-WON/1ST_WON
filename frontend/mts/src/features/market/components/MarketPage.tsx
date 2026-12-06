import "./market-search.css";
import { useState } from "react";
import {
  domesticStocks,
  overseasStocks,
  sortStocks,
} from "@/features/home/mocks/stocks";
import type { Stock } from "@/features/home/mocks/stocks";
import { StockList } from "@/features/home/components/StockList";
import { Icon } from "@/shared/components/Icon";

export default function MarketPage({
  overseas,
  navigate,
}: {
  overseas: boolean;
  navigate: (value: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("거래량");
  const [selected, setSelected] = useState<Stock | null>(null);
  const stocks = sortStocks(
    overseas ? overseasStocks : domesticStocks,
    sort,
  ).filter((s) =>
    (s.name + s.id).toLowerCase().includes(query.toLowerCase().trim()),
  );
  return (
    <main className="products-page">
      <h1>시장</h1>
      <label className="mts-search">
        <Icon name="search" size={18} />
        <input
          aria-label="시장 종목 검색"
          placeholder="종목명·종목코드"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      <div className="issue-periods">
        {[
          ["stocks", "국내"],
          ["overseas", "해외"],
        ].map(([path, label]) => (
          <button
            key={path}
            aria-pressed={overseas === (path === "overseas")}
            onClick={() => navigate(path)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="list-filters">
        <select
          aria-label="시세 정렬"
          value={sort}
          onChange={(e) => setSort(e.target.value)}
        >
          {["거래량", "상승률", "하락률"].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </div>
      {selected && (
        <div className="auth-summary" role="status">
          <strong>
            {selected.name} · {selected.id}
          </strong>
          <p>
            모의 현재가 {selected.price} · {selected.change}%
          </p>
        </div>
      )}
      <StockList
        stocks={stocks}
        onSelect={(s) =>
          s.id === "005930" ? navigate("samsung") : setSelected(s)
        }
      />
      {!stocks.length && (
        <p className="issue-empty">일치하는 종목이 없습니다.</p>
      )}
    </main>
  );
}
