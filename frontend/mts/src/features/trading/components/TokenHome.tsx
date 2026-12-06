import { useState } from "react";
import { Icon } from "@/shared/components/Icon";
import { compareAmount, formatWon } from "@/shared/lib/money";
import type { ProductQuote } from "../mocks/productQuotes";
import type { TokenListProps } from "../hooks/useTokenList";
import { QuoteChange, sectorMarks } from "./QuoteValue";

import "./token-home.css";
import { TradableSecurityList } from "./TradableSecurities";
import SortSelect from "@/shared/components/SortSelect";

const img = (name: string) => `${import.meta.env.BASE_URL}images/${name}`;
const SLIDES = [
  {
    icon: "subscription-guide.png",
    title: "청약 중인 사업을 한 눈에",
    sub: "진행 중인 청약 바로 보기",
    to: "subscriptions",
  },
  {
    icon: "contract-icon.png",
    title: "투자계약증권이 처음이라면?",
    sub: "청약 전 꼭 알아둘 내용",
    to: "issuers",
  },
];
export function TokenList({
  products,
  navigate,
  recentTokens,
  removeRecent,
}: TokenListProps) {
  const [query, setQuery] = useState("");
  const [tag, setTag] = useState("");
  const [sort, setSort] = useState<"rate" | "name" | "price">("rate");
  const tags = [...new Set(products.map((p) => p.category))];

  const rows = products.filter(
    (p) =>
      (!tag || p.category === tag) &&
      (p.issuer + p.name + p.id)
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  if (sort === "rate") rows.sort((a, b) => compareAmount(b.rate, a.rate));
  if (sort === "name")
    rows.sort((a, b) => a.issuer.localeCompare(b.issuer, "ko"));
  if (sort === "price") rows.sort((a, b) => compareAmount(b.price, a.price));

  const recent = recentTokens
    .map((id) => products.find((p) => p.id === id))
    .filter((product): product is ProductQuote => product !== undefined);

  return (
    <div className="token-list">
      <section
        className="recent-section token-recent"
        aria-labelledby="token-recent-title"
      >
        <div className="section-heading">
          <h2 id="token-recent-title">최근 본 투자계약증권</h2>
          <button className="text-link" onClick={() => navigate("activity")}>
            더 보기 <Icon name="chevron" size={18} />
          </button>
        </div>
        <div className="recent-cards">
          {recent.map((p) => {
            return (
              <article className="recent-card" key={p.id}>
                <button
                  className="recent-stock"
                  onClick={() => navigate("products/" + p.id)}
                >
                  <span>{p.issuer}</span>
                  <QuoteChange value={p.rate} className="stock-change" />
                </button>
                <button
                  className="remove-recent"
                  aria-label={`${p.issuer} 최근 기록 삭제`}
                  onClick={() => removeRecent(p.id)}
                >
                  <Icon name="close" size={16} />
                </button>
              </article>
            );
          })}
          {!recent.length && (
            <p className="empty-recent">최근 본 투자계약증권이 없어요.</p>
          )}
        </div>
      </section>
      <label className="token-search">
        <Icon name="search" size={22} />
        <input
          aria-label="기업 또는 상품 검색"
          placeholder="이런 사업은 어때요?"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      <div className="token-tags" role="group" aria-label="업종">
        <button aria-pressed={!tag} onClick={() => setTag("")}>
          #전체
        </button>
        {tags.map((t) => (
          <button
            key={t}
            aria-pressed={tag === t}
            onClick={() => setTag(t === tag ? "" : t)}
          >
            #{t}
          </button>
        ))}
      </div>

      <section className="token-rank" aria-labelledby="tradable-heading">
        <div className="token-rank-head">
          <h2 id="tradable-heading">거래 가능 종목</h2>
        </div>
        <TradableSecurityList />
      </section>

      <section className="token-rank" aria-labelledby="token-rank-title">
        <div className="token-rank-head">
          <h2 id="token-rank-title">최근 시세가 좋은 사업</h2>
          <SortSelect
            value={sort}
            onChange={setSort}
            options={[
              { value: "rate", label: "등락률순" },
              { value: "name", label: "기업명순" },
              { value: "price", label: "가격순" },
            ]}
          />
        </div>
        <p className="token-rank-sub">모의 시세 · 5초마다 갱신</p>
        <ol>
          {rows.map((p, i) => {
            return (
              <li key={p.id}>
                <button onClick={() => navigate("products/" + p.id)}>
                  <b className="token-no">{i + 1}</b>
                  <span className="token-mark" aria-hidden="true">
                    {sectorMarks[p.category] ?? "🏭"}
                  </span>
                  <span className="token-name">
                    <strong>{p.issuer}</strong>
                    <small>{p.name}</small>
                  </span>
                  <span className="token-value">
                    <QuoteChange value={p.rate} />
                    <small>{formatWon(p.price)}</small>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
        {!rows.length && (
          <p className="token-empty">조건에 맞는 공개 상품이 없어요.</p>
        )}
      </section>
      <button className="guide-link" onClick={() => navigate("tokenlist")}>
        다른 투자계약증권상품 더보기 <Icon name="chevron" size={16} />
      </button>
    </div>
  );
}

export default function TokenHome(props: TokenListProps) {
  const [slide, setSlide] = useState(0);
  const { navigate } = props;

  return (
    <main className="token-page">
      <header className="token-hero">
        <div className="token-bar">
          <button
            className="token-back"
            aria-label="뒤로 가기"
            onClick={() => navigate("issuers")}
          >
            <Icon name="chevron" size={22} />
          </button>
          <h1>투자계약증권</h1>
          <button className="token-fav" onClick={() => navigate("favorites")}>
            관심기업
          </button>
        </div>
        <div
          className="token-slides"
          onScroll={(e) =>
            setSlide(
              Math.round(
                e.currentTarget.scrollLeft / e.currentTarget.clientWidth,
              ),
            )
          }
        >
          {SLIDES.map((s) => (
            <button
              key={s.title}
              className="token-slide"
              onClick={() => navigate(s.to)}
            >
              <img src={img(s.icon)} alt="" aria-hidden="true" />
              <span>
                <strong>{s.title}</strong>
                <small>{s.sub}</small>
              </span>
            </button>
          ))}
        </div>
        <div className="token-dots" aria-hidden="true">
          {SLIDES.map((s, i) => (
            <i key={s.title} className={i === slide ? "on" : ""} />
          ))}
        </div>
      </header>
      <TokenList {...props} />
    </main>
  );
}
