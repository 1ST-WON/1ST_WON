import { useEffect, useRef, useState } from "react";
import { Artwork } from "@/shared/components/Artwork";
import { Icon } from "@/shared/components/Icon";
import { useDragScroll } from "@/shared/hooks/useDragScroll";
import { RotatingBanner } from "@/features/home/components/HomeExtras";
import {
  CountryToggle,
  FilterChips,
  StockList,
} from "@/features/home/components/StockList";
import type { Market } from "@/features/home/components/StockList";
import {
  domesticStocks,
  overseasStocks,
  sortStocks,
} from "@/features/home/mocks/stocks";
import { useTokenList } from "@/features/trading/hooks/useTokenList";
import { StockTwitsCard, StockPickCard } from "./DiscoverSections";
import TokenRanking from "./TokenRanking";

const tabs = [
  "실시간 랭킹",
  "투자계약증권",
  "StockTwits",
  "주식 골라보기",
] as const;
type DiscoverTab = (typeof tabs)[number];

export default function DiscoverScreen() {
  const { notify, selectStock, favoriteStocks, toggleFavoriteStock } =
    useTokenList();
  const [tab, setTab] = useState<DiscoverTab>("실시간 랭킹");
  const pageRef = useRef<HTMLElement>(null);
  const { ref, handlers, dragged } = useDragScroll<HTMLElement>();
  // 강조된 탭이 잘려 보이지 않게 탭 줄을 따라 움직인다
  useEffect(() => {
    const bar = ref.current,
      btn = bar?.querySelector<HTMLElement>(".active");
    if (!bar || !btn || !bar.clientWidth) return;
    const target = btn.offsetLeft - (bar.clientWidth - btn.offsetWidth) / 2;
    bar.scrollTo({ left: Math.max(0, target), behavior: "smooth" });
  }, [tab, ref]);
  useEffect(() => {
    const sections = pageRef.current?.querySelectorAll(
      "[data-discover-section]",
    );
    const ranking = sections?.[0];
    const box = ranking?.closest(".page-scroll");
    if (!box || !sections || !ranking) return;
    // 화면 중간선을 지난 가장 아래 구간의 탭을 강조한다
    const spy = () => {
      const c = box.getBoundingClientRect();
      if (!c.height || !ranking.getBoundingClientRect().height) return;
      const atEnd =
        box.scrollTop > 0 &&
        box.scrollTop + box.clientHeight >= box.scrollHeight - 2;
      let current: DiscoverTab = tabs[0];
      for (const [index, name] of tabs.entries()) {
        const el = sections[index];
        if (el && el.getBoundingClientRect().top - c.top < c.height * 0.5)
          current = name;
      }
      setTab(atEnd ? "주식 골라보기" : current);
    };
    box.addEventListener("scroll", spy, { passive: true });
    return () => box.removeEventListener("scroll", spy);
  }, []);
  const goTab = (index: number) =>
    pageRef.current
      ?.querySelectorAll("[data-discover-section]")
      [index]?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
  const [country, setCountry] = useState<Market>("kr");
  const [filter, setFilter] = useState("조회수");
  const stocks = country === "kr" ? domesticStocks : overseasStocks;

  return (
    <main className="discover-page" ref={pageRef}>
      <RotatingBanner className="discover-banner" />
      <nav
        className="discover-tabs"
        aria-label="발견 메뉴"
        ref={ref}
        {...handlers}
      >
        {tabs.map((label, index) => (
          <button
            key={label}
            className={tab === label ? "active" : ""}
            aria-current={tab === label ? "page" : undefined}
            onClick={() => {
              if (!dragged()) goTab(index);
            }}
          >
            <span>{label}</span>
          </button>
        ))}
      </nav>

      <section
        className="ranking-card"
        aria-labelledby="ranking-title"
        data-discover-section
      >
        <div className="ranking-heading">
          <h1 id="ranking-title">실시간 랭킹</h1>
          <div className="ranking-tools">
            <button
              className="ranking-scope"
              onClick={() => notify("전체 종목을 보고 있어요.")}
            >
              <span>전체</span>
              <Icon name="dots" size={19} />
            </button>
            <CountryToggle value={country} onChange={setCountry} />
          </div>
        </div>
        <FilterChips
          items={["조회수", "상승률", "하락률", "거래금액", "거래량"]}
          value={filter}
          onChange={setFilter}
          label="실시간 랭킹 정렬"
        />
        <StockList
          stocks={sortStocks(stocks, filter)}
          ranked
          onSelect={selectStock}
          favorites={favoriteStocks}
          onToggleFavorite={toggleFavoriteStock}
        />
        <button
          className="ranking-more"
          onClick={() => notify("전체 랭킹 화면은 준비 중이에요.")}
        >
          더 보기 <Icon name="chevron" size={20} />
        </button>
      </section>

      <div className="discover-token" data-discover-section>
        <TokenRanking />
      </div>

      <button
        className="ai-banner"
        onClick={() => notify("AI 투자정보 화면은 준비 중이에요.")}
      >
        <span className="ai-copy">
          <span>투자정보</span>
          <strong>
            AI가 말해주는
            <br />
            종목 움직임의 이유
          </strong>
        </span>
        <Artwork name="robot" className="robot-art" />
      </button>

      <div className="discover-token" data-discover-section>
        <StockTwitsCard
          notify={notify}
          selectStock={selectStock}
          favorites={favoriteStocks}
          onToggleFavorite={toggleFavoriteStock}
        />
      </div>
      <div className="discover-token" data-discover-section>
        <StockPickCard
          notify={notify}
          selectStock={selectStock}
          favorites={favoriteStocks}
          onToggleFavorite={toggleFavoriteStock}
        />
      </div>
    </main>
  );
}
