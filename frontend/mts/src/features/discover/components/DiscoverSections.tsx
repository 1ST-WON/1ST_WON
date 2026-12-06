import { useState } from "react";
import { Artwork } from "@/shared/components/Artwork";
import { Icon } from "@/shared/components/Icon";
import {
  StockList,
  FilterChips,
  CountryToggle,
} from "@/features/home/components/StockList";
import type { Market } from "@/features/home/components/StockList";
import type { Stock } from "@/features/home/mocks/stocks";
import {
  domesticStocks,
  overseasStocks,
  sortStocks,
} from "@/features/home/mocks/stocks";
import "./discover-sections.css";

type Props = {
  notify: (message: string) => void;
  selectStock: (stock: Stock) => void;
  favorites: string[];
  onToggleFavorite: (id: string) => void;
};
export function StockTwitsCard({
  notify,
  selectStock,
  favorites,
  onToggleFavorite,
}: Props) {
  const [mood, setMood] = useState("상승언급");
  const bull = mood === "상승언급";
  return (
    <section className="ranking-card dx-card" aria-labelledby="twits-title">
      <div className="dx-head">
        <h2 id="twits-title">
          Stocktwits
          <br />
          인기 종목{" "}
          <button
            className="dx-help"
            aria-label="Stocktwits 인기 종목 설명"
            onClick={() =>
              notify(
                "Stocktwits 게시글에서 언급이 많은 종목이에요. 모의 데이터예요.",
              )
            }
          >
            ?
          </button>
        </h2>
        <div className="dx-meta">
          <time>ET 12.05 10:00 기준</time>
          <span className="dx-flag">
            <Artwork name="us" />
          </span>
        </div>
      </div>
      <div className="dx-segment" role="group" aria-label="언급 방향">
        {["상승언급", "하락언급"].map((x) => (
          <button key={x} aria-pressed={mood === x} onClick={() => setMood(x)}>
            {x === "상승언급" ? "상승언급" : "하락언급"}
          </button>
        ))}
      </div>
      <p className={`dx-tag ${bull ? "bull" : "bear"}`}>
        <b>#{bull ? "Bullish" : "Bearish"}</b> {bull ? "상승" : "하락"} 언급이
        많아요
      </p>
      <StockList
        stocks={sortStocks(overseasStocks, bull ? "상승언급" : "하락률").slice(
          0,
          3,
        )}
        onSelect={selectStock}
        favorites={favorites}
        onToggleFavorite={onToggleFavorite}
      />
      <button
        className="ranking-more"
        onClick={() => notify("Stocktwits 전체 화면은 준비 중이에요.")}
      >
        더 보기 <Icon name="chevron" size={20} />
      </button>
    </section>
  );
}

const PICKS = ["서학개미 Pick", "애널리스트 주목", "투자대가 Pick"];
export function StockPickCard({
  notify,
  selectStock,
  favorites,
  onToggleFavorite,
}: Props) {
  const [country, setCountry] = useState<Market>("us");
  const [pick, setPick] = useState(PICKS[0]);
  const base = country === "us" ? overseasStocks : domesticStocks;
  const list =
    pick === PICKS[0]
      ? sortStocks(base, "거래량")
      : pick === PICKS[1]
        ? sortStocks(base, "상승률")
        : sortStocks(base, "하락률");
  return (
    <section className="ranking-card dx-card" aria-labelledby="pick-title">
      <div className="dx-head single">
        <h2 id="pick-title">주식 골라보기</h2>
        <CountryToggle value={country} onChange={setCountry} />
      </div>
      <FilterChips
        items={PICKS}
        value={pick}
        onChange={setPick}
        label="주식 골라보기 기준"
      />
      <StockList
        stocks={list}
        onSelect={selectStock}
        favorites={favorites}
        onToggleFavorite={onToggleFavorite}
      />
      <button
        className="ranking-more"
        onClick={() => notify("주식 골라보기 전체 화면은 준비 중이에요.")}
      >
        더 보기 <Icon name="chevron" size={20} />
      </button>
    </section>
  );
}
