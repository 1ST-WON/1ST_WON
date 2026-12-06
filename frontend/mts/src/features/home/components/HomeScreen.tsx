import { useState } from "react";
import { Icon } from "@/shared/components/Icon";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { useTokenList } from "@/features/trading/hooks/useTokenList";
import { domesticStocks, overseasStocks, sortStocks } from "../mocks/stocks";
import HomeExtras, { PromoBanner } from "./HomeExtras";
import { Change, CountryToggle, FilterChips, StockList } from "./StockList";
import type { Market } from "./StockList";

function BeeMascot() {
  return (
    <img
      className="bee-mascot"
      src={`${import.meta.env.BASE_URL}images/wibee.png`}
      alt=""
      aria-hidden="true"
    />
  );
}

export function Hero({
  openAuth,
  openAssets,
}: {
  openAuth: () => void;
  openAssets?: () => void;
}) {
  const { signedIn, sessionNotice } = useAuth();
  return (
    <div className="hero-card">
      <div className="hero-copy">
        <p>나의 투자 생활</p>
        <h1>
          오늘의 혁신을
          <br />
          내일의 가치로
        </h1>
        {signedIn && openAssets && (
          <button className="asset-btn" onClick={openAssets}>
            내 자산 보기 <Icon name="chevron" size={15} />
          </button>
        )}
        <BeeMascot />
      </div>
      {!signedIn && sessionNotice && <p role="status">{sessionNotice}</p>}
      {!signedIn && (
        <button className="login-banner" onClick={openAuth}>
          <img
            className="shield-art"
            src={`${import.meta.env.BASE_URL}images/shield.png`}
            alt=""
            aria-hidden="true"
          />
          <span>
            <strong>더 안전하게 이용하세요</strong>
            <span>우리투자증권 로그인하기</span>
          </span>
          <Icon name="chevron" size={19} />
        </button>
      )}
    </div>
  );
}

function StockSections({ openActivity }: { openActivity: () => void }) {
  const { recentStocks, removeRecentStock, selectStock } = useTokenList();
  const [country, setCountry] = useState<Market>("us");
  const [filter, setFilter] = useState("해외인기");
  const stocks = country === "us" ? overseasStocks : domesticStocks;

  return (
    <>
      <section className="recent-section" aria-labelledby="recent-title">
        <div className="section-heading">
          <h2 id="recent-title">최근 본 종목</h2>
          <button className="text-link" onClick={openActivity}>
            더 보기 <Icon name="chevron" size={18} />
          </button>
        </div>
        <div className="recent-cards">
          {recentStocks.map((stock) => (
            <article className="recent-card" key={stock.id}>
              <button
                className="recent-stock"
                onClick={() => selectStock(stock)}
              >
                <span>{stock.name}</span>
                <Change value={stock.change} />
              </button>
              <button
                className="remove-recent"
                aria-label={`${stock.name} 최근 기록 삭제`}
                onClick={() => removeRecentStock(stock.id)}
              >
                <Icon name="close" size={16} />
              </button>
            </article>
          ))}
          {!recentStocks.length && (
            <p className="empty-recent">최근 본 종목이 없어요.</p>
          )}
        </div>
      </section>

      <section className="trending-section" aria-labelledby="trending-title">
        <div className="section-heading">
          <h2 id="trending-title">지금 뜨는 종목</h2>
          <CountryToggle
            value={country}
            onChange={(value) => {
              setCountry(value);
              setFilter(value === "us" ? "해외인기" : "국내인기");
            }}
          />
        </div>
        <FilterChips
          items={[
            country === "us" ? "해외인기" : "국내인기",
            "거래량",
            "상승률",
            "상승언급",
            "하락률",
          ]}
          value={filter}
          onChange={setFilter}
          label="인기 종목 정렬"
        />
        <StockList stocks={sortStocks(stocks, filter)} onSelect={selectStock} />
      </section>
    </>
  );
}

export default function HomeScreen() {
  const { navigate, notify } = useTokenList();
  const [promo, setPromo] = useState(0);

  return (
    <main className="my-page">
      <PromoBanner index={promo} />
      <section className="welcome-section" aria-label="시작하기">
        <Hero
          openAuth={() => navigate("auth")}
          openAssets={() => navigate("assets")}
        />
      </section>
      <StockSections openActivity={() => navigate("activity")} />
      <HomeExtras notify={notify} index={promo} setIndex={setPromo} />
    </main>
  );
}
