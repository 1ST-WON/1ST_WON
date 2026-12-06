import { useRef, useState } from "react";
import type { MouseEvent, PointerEvent } from "react";
import { useNavigate } from "react-router-dom";
import { Icon } from "@/shared/components/Icon";
import { compareAmount, compareProportion } from "@/shared/lib/money";
import SortSelect from "@/shared/components/SortSelect";
import { useTokenList } from "../hooks/useTokenList";
import { useCatalogOfferings } from "@/features/offering/hooks/offeringContext";
import { TradableSecurityList } from "./TradableSecurities";
import CatalogRow from "./CatalogRow";
import type { CatalogItem } from "./CatalogRow";

const TAGS = ["전체", "시세 거래", "청약 중", "청약 예정", "청약 마감"];
const SORTS = ["기본순", "상승률순", "하락률순", "모집 달성률순"];
export default function TokenAll() {
  const offerings = useCatalogOfferings();
  const { products, favorites, toggleFavorite, navigate } = useTokenList();
  const router = useNavigate();
  const [tag, setTag] = useState("전체");
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("기본순");
  const chipsRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; left: number; moved: boolean } | null>(null);
  const onChipsDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse")
      drag.current = {
        x: e.clientX,
        left: e.currentTarget.scrollLeft,
        moved: false,
      };
  };
  const onChipsMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    if (Math.abs(dx) > 4) d.moved = true;
    e.currentTarget.scrollLeft = d.left - dx;
  };
  const onChipsUp = () => {
    setTimeout(() => {
      drag.current = null;
    }, 0);
  };
  const pickTag = (t: string, e: MouseEvent<HTMLButtonElement>) => {
    if (drag.current?.moved) return;
    setTag(t);
    e.currentTarget.scrollIntoView({
      behavior: "smooth",
      inline: "center",
      block: "nearest",
    });
  };

  const catalog: CatalogItem[] = [
    ...[...products]
      .sort((a, b) => compareAmount(b.rate, a.rate))
      .map((item) => ({ ...item, kind: "quote" as const })),
    ...offerings.map((item) => ({ ...item, kind: "offering" as const })),
  ];
  const search = query.trim().toLowerCase();
  const rows = catalog.filter((item) => {
    const label = item.kind === "quote" ? "시세 거래" : item.status;
    return (
      (tag === "전체" || tag === label) &&
      (item.issuer + item.name + item.id).toLowerCase().includes(search)
    );
  });
  if (sort !== "기본순")
    rows.sort((a, b) => {
      if (sort === "모집 달성률순") {
        if (a.kind === "offering" && b.kind === "offering")
          return compareProportion(
            [b.subscribed, b.total],
            [a.subscribed, a.total],
          );
        return a.kind === b.kind ? 0 : a.kind === "offering" ? -1 : 1;
      }
      if (a.kind === "quote" && b.kind === "quote")
        return sort === "하락률순"
          ? compareAmount(a.rate, b.rate)
          : compareAmount(b.rate, a.rate);
      return a.kind === b.kind ? 0 : a.kind === "quote" ? -1 : 1;
    });

  return (
    <main className="tall-page">
      <div className="tall-bar">
        <button aria-label="뒤로 가기" onClick={() => router(-1)}>
          <Icon name="chevron" size={24} />
        </button>
        <button
          aria-label="상품 검색"
          aria-pressed={searching}
          onClick={() => setSearching((s) => !s)}
        >
          <Icon name="search" size={26} />
        </button>
      </div>
      <h1>투자계약증권</h1>
      <p className="tall-sub">모의 시세 • 시세 거래와 청약 사업 전체</p>
      {searching && (
        <input
          className="tall-search"
          autoFocus
          aria-label="투자계약증권 검색"
          placeholder="기업명이나 상품명을 입력하세요"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      )}
      <div
        className="tall-chips"
        role="group"
        aria-label="분류"
        ref={chipsRef}
        onPointerDown={onChipsDown}
        onPointerMove={onChipsMove}
        onPointerUp={onChipsUp}
        onPointerLeave={onChipsUp}
        onWheel={(e) => {
          if (Math.abs(e.deltaY) > Math.abs(e.deltaX))
            e.currentTarget.scrollLeft += e.deltaY;
        }}
      >
        {TAGS.map((t) => (
          <button
            key={t}
            aria-pressed={tag === t}
            onClick={(e) => pickTag(t, e)}
          >
            {t}
          </button>
        ))}
      </div>
      <div className="tall-sortbar">
        <SortSelect value={sort} options={SORTS} onChange={setSort} />
      </div>
      {(tag === "전체" || tag === "시세 거래") && (
        <section className="token-rank" aria-label="거래 가능 종목">
          <div className="token-rank-head">
            <h2>거래 가능 종목</h2>
          </div>
          <TradableSecurityList search={query} />
        </section>
      )}
      <ul className="tall-list">
        {rows.map((item) => (
          <CatalogRow
            key={item.id}
            item={item}
            favorite={favorites.includes(item.id)}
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
      {!rows.length && <p className="tall-empty">일치하는 상품이 없어요.</p>}
    </main>
  );
}
