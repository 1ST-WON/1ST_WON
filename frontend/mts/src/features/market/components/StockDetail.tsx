import { useId, useRef, useState } from "react";
import { Artwork } from "@/shared/components/Artwork";
import { Icon } from "@/shared/components/Icon";
import { StatusBar } from "@/shared/components/MtsNavigation";
import type { RefObject } from "react";
import "./stock-detail.css";
import "./stock-lower-sections.css";
import StockLowerSections from "./StockLowerSections";
import {
  samsungDisclosures as disclosures,
  samsungNews as news,
} from "../mocks/news";

type ChartPeriod = "1일" | "1주" | "1달" | "3달" | "1년" | "5년";
function PriceChart({ period }: { period: ChartPeriod }) {
  const fillId = useId();
  // Illustrative paths, following the supplied reference. No live price feed.
  const paths = {
    "1일":
      "M6 132 L16 100 H26 L36 67 L46 100 L56 132 H76 L86 198 H116 L126 231 L146 166 L156 198 H186 L196 232 H226 L246 166 H256 L276 100 H296 L306 67 H316 L326 132 L336 100 L346 132 H356 L366 165 L376 132 H386",
    "1주":
      "M6 192 L26 161 L46 172 L66 135 L86 146 L106 98 L126 112 L146 82 L166 114 L186 104 L206 148 L226 121 L246 155 L266 134 L286 170 L306 145 L326 163 L346 123 L366 143 L386 132",
    "1달":
      "M6 218 L26 205 L46 215 L66 174 L86 182 L106 155 L126 167 L146 135 L166 160 L186 122 L206 131 L226 92 L246 114 L266 80 L286 105 L306 97 L326 119 L346 106 L366 142 L386 132",
    "3달":
      "M6 226 L36 210 L66 221 L96 187 L126 195 L156 143 L186 172 L216 130 L246 144 L276 92 L306 112 L336 75 L366 101 L386 132",
    "1년":
      "M6 240 L36 224 L66 228 L96 208 L126 214 L156 180 L186 187 L216 155 L246 162 L276 119 L306 140 L336 87 L366 104 L386 132",
    "5년":
      "M6 253 L36 230 L66 243 L96 211 L126 227 L156 192 L186 204 L216 160 L246 181 L276 145 L306 162 L336 96 L366 112 L386 132",
  };
  const path = paths[period];
  return (
    <svg
      className="price-chart"
      viewBox="0 0 392 310"
      role="img"
      aria-label={`삼성전자 ${period} 주가 차트, 예시 데이터`}
    >
      <defs>
        <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#f9fbff" stopOpacity=".1" />
          <stop offset="1" stopColor="#d7e3fd" stopOpacity=".95" />
        </linearGradient>
      </defs>
      <text x="0" y="18" className="chart-high">
        최고 215,500원
      </text>
      <line
        x1="2"
        x2="388"
        y1="33"
        y2="33"
        stroke="#d1d3d6"
        strokeWidth="1.2"
        strokeDasharray="3 4"
      />
      <circle cx="25" cy="32" r="2.4" fill="#f13547" />
      <path d={`${path} L386 33 L6 33 Z`} fill={`url(#${fillId})`} />
      <path
        d={path}
        fill="none"
        stroke="#2d6bed"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <circle cx="215" cy="268" r="2.4" fill="#2865ed" />
      <text x="215" y="290" textAnchor="middle" className="chart-low">
        최저 212,000원
      </text>
    </svg>
  );
}

function MoreButton({ onClick }: { onClick: () => void }) {
  return (
    <button className="detail-more" onClick={onClick}>
      더보기 <Icon name="chevron" size={19} />
    </button>
  );
}

export default function StockDetailPage({
  notify,
  onBack,
  favorite,
  toggleFavorite,
}: {
  notify: (message: string) => void;
  onBack: () => void;
  favorite: boolean;
  toggleFavorite: () => void;
}) {
  const [compact, setCompact] = useState(false);
  const scrollRef = useRef<HTMLElement>(null);
  const [period, setPeriod] = useState<ChartPeriod>("1일");
  const [newsTab, setNewsTab] = useState("뉴스");
  const chartRef = useRef<HTMLElement>(null);
  const newsRef = useRef<HTMLElement>(null);

  const scrollToSection = (ref: RefObject<HTMLElement | null>) => {
    if (!ref.current || !scrollRef.current) return;
    const scroller = scrollRef.current;
    const top =
      ref.current.getBoundingClientRect().top -
      scroller.getBoundingClientRect().top +
      scroller.scrollTop;
    scroller.scrollTo({
      top,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  };

  const handleTab = (label: string) => {
    if (label === "홈")
      scrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
    else if (label === "차트") scrollToSection(chartRef);
    else if (label === "뉴스") scrollToSection(newsRef);
    else notify(`${label} 화면은 준비 중이에요.`);
  };

  return (
    <div className="stock-detail-layout">
      <header className="detail-header">
        <StatusBar page="samsung" />
        <div className="detail-toolbar">
          <button
            className="icon-button detail-back"
            onClick={onBack}
            aria-label="이전 화면으로"
          >
            <Icon name="back" size={27} />
          </button>
          <div className="detail-toolbar-actions">
            <button
              className="icon-button"
              aria-label="종목 검색"
              onClick={() => notify("종목 검색 화면은 준비 중이에요.")}
            >
              <Icon name="search" size={28} />
            </button>
            <button
              className={`icon-button favorite-button ${favorite ? "is-favorite" : ""}`}
              aria-label="삼성전자 관심종목"
              aria-pressed={favorite}
              onClick={toggleFavorite}
            >
              <Icon name="heart" size={27} />
            </button>
            <button
              className="icon-button"
              aria-label="종목 더보기"
              onClick={() => notify("종목 메뉴는 준비 중이에요.")}
            >
              <Icon name="dots" className="horizontal-dots" size={26} />
            </button>
            <button
              className="market-selector"
              onClick={() => notify("통합 시세를 보고 있어요.")}
            >
              통합 <Icon name="down" size={17} />
            </button>
          </div>
        </div>
        <div className={`detail-summary ${compact ? "is-compact" : ""}`}>
          <h1>
            삼성전자 <span className="stock-name-caret" aria-hidden="true" />
          </h1>
          <div className="detail-price-line">
            <strong>214,000원</strong>
            <span>▾1,500 (-0.70%)</span>
          </div>
          {!compact && (
            <p className="detail-metrics">
              증거금 30 · 신용 45 · 대출 60 · 거래량 17,213,072주
            </p>
          )}
        </div>
        <nav className="stock-detail-tabs" aria-label="삼성전자 상세 메뉴">
          {["홈", "차트", "호가", "체결", "거래동향", "뉴스"].map((label) => (
            <button
              key={label}
              className={label === "홈" ? "active" : ""}
              aria-current={label === "홈" ? "page" : undefined}
              onClick={() => handleTab(label)}
            >
              {label}
            </button>
          ))}
        </nav>
      </header>

      <main
        className="detail-scroll"
        id="detail-content"
        ref={scrollRef}
        tabIndex={-1}
        aria-label="삼성전자 상세 정보"
        onScroll={(event) => setCompact(event.currentTarget.scrollTop > 16)}
      >
        <section
          className="detail-chart-section"
          ref={chartRef}
          aria-label="삼성전자 주가 차트"
        >
          <div className="previous-close">--- 전일종가</div>
          <PriceChart period={period} />
          <div className="chart-periods" role="group" aria-label="차트 기간">
            {(["1일", "1주", "1달", "3달", "1년", "5년"] as const).map(
              (item) => (
                <button
                  key={item}
                  className={period === item ? "selected" : ""}
                  aria-pressed={period === item}
                  onClick={() => setPeriod(item)}
                >
                  {item}
                </button>
              ),
            )}
            <button
              aria-label="캔들 차트"
              onClick={() => notify("캔들 차트는 준비 중이에요.")}
            >
              <Icon name="candles" size={23} />
            </button>
          </div>
        </section>

        <section
          className="detail-section news-section"
          ref={newsRef}
          aria-labelledby="news-title"
        >
          <h2 id="news-title">오늘의 뉴스</h2>
          <div
            className="news-segmented"
            role="group"
            aria-label="뉴스 또는 공시 선택"
          >
            {["뉴스", "공시"].map((label) => (
              <button
                key={label}
                className={newsTab === label ? "selected" : ""}
                aria-pressed={newsTab === label}
                onClick={() => setNewsTab(label)}
              >
                {label}
              </button>
            ))}
          </div>
          {newsTab === "뉴스" ? (
            <ul className="detail-news-list">
              {news.map((item) => (
                <li key={item.id}>
                  <button
                    className="detail-news-item"
                    onClick={() => notify("기사 상세 화면은 준비 중이에요.")}
                  >
                    <span className="news-text">
                      <strong>{item.title}</strong>
                      <span>
                        {item.date} · {item.source}
                      </span>
                    </span>
                    <Artwork name={item.image} className="news-thumbnail" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <ul className="detail-news-list">
              {disclosures.map((item) => (
                <li key={item.id}>
                  <button
                    className="detail-news-item disclosure-item"
                    onClick={() => notify("공시 상세 화면은 준비 중이에요.")}
                  >
                    <span className="news-text">
                      <strong>{item.title}</strong>
                      <span>{item.date}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <MoreButton
            onClick={() => notify(`${newsTab} 전체 화면은 준비 중이에요.`)}
          />
        </section>

        <StockLowerSections notify={notify} />
      </main>
    </div>
  );
}
