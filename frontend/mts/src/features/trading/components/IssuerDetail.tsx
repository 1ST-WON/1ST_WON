import { formatChangeRate, formatWon } from "@/shared/lib/money";
import type { Period, ProductDetail } from "../mocks/productQuotes";
import type { SourceField } from "../mocks/sampleIssues";
import { useState } from "react";
import type { ReactNode } from "react";
import { Icon } from "@/shared/components/Icon";
import "./products.css";

import QuoteChart from "./QuoteChart";

function SourceFields({ fields }: { fields: SourceField[] }) {
  if (!fields.length)
    return <p className="issue-empty">공개된 항목이 없습니다.</p>;
  return (
    <dl className="source-fields">
      {fields.map((f) => (
        <div key={f.section + f.label}>
          <dt>{f.label}</dt>
          <dd>{f.value}</dd>
        </div>
      ))}
    </dl>
  );
}
function PublicDocuments({ fields }: { fields: SourceField[] }) {
  const [selection, setSelection] = useState<string | null>(null);
  const groups = [...new Set(fields.map((f) => f.section))].map((section) =>
    fields.filter((f) => f.section === section),
  );
  if (!groups.length) return <p>공개된 제출서류가 없습니다.</p>;
  const selected =
    groups.find((group) => group[0].section === selection) || groups[0];
  return (
    <>
      <nav className="document-picker" aria-label="공개서류 선택">
        {groups.map(([doc]) => (
          <button
            key={doc.section}
            aria-pressed={selected[0].section === doc.section}
            aria-controls="document-content"
            onClick={() => setSelection(doc.section)}
            onFocus={() => setSelection(doc.section)}
            onPointerEnter={(event) => {
              if (event.pointerType === "mouse") setSelection(doc.section);
            }}
          >
            {doc.doc}
          </button>
        ))}
      </nav>
      <article
        id="document-content"
        className="document-content"
        key={selected[0].section}
      >
        <h3>{selected[0].doc}</h3>
        <SourceFields fields={selected} />
      </article>
    </>
  );
}
export default function IssuerDetail({
  product,
  period,
  onPeriod,
  onBack,
  onOrder,
  ordersDisabled,
  favorite,
  onFavorite,
  tradingConditions,
  tradingStatus,
  guidedOrder = false,
}: {
  product: Omit<ProductDetail, "price" | "fields"> & {
    price: bigint | null;
    fields: SourceField[];
  };
  period: Period;
  onPeriod: (period: Period) => void;
  onBack: () => void;
  onOrder: (side: "order" | "sell") => void;
  ordersDisabled: boolean;
  favorite: boolean;
  onFavorite: () => void;
  tradingConditions?: ReactNode;
  tradingStatus?: string;
  guidedOrder?: boolean;
}) {
  const [tab, setTab] = useState("홈");
  const [newsType, setNewsType] = useState("뉴스");
  const { fields, issuer, name, change, price } = product;
  const financial = fields.filter((f) => f.section === "financial_statements");
  const updates = product.updates.filter((n) => n.type === newsType);
  const tone = change < BigInt(0) ? "fall" : change > BigInt(0) ? "rise" : "";
  return (
    <main className="issuer-detail">
      <div className="issue-tools">
        <button onClick={onBack} aria-label="발행기업 목록">
          <Icon name="back" />
        </button>
        <span>
          {price === null ? "투자자 공개 정보" : "가상기업 · 모의 시세"}
        </span>
        <button
          aria-label="관심기업"
          aria-pressed={favorite}
          onClick={onFavorite}
        >
          <Icon name="heart" />
        </button>
      </div>
      <header className="issue-summary">
        <span>
          {product.category} · {product.id}
        </span>
        <h1>{issuer}</h1>
        <p>{name}</p>
        <strong className={tone}>
          {price === null ? "시세 미제공" : formatWon(price)}
        </strong>
        {price !== null && (
          <div className={tone}>
            기준가 대비 {change > BigInt(0) ? "+" : ""}
            {formatWon(change)} (
            {formatChangeRate(product.rate).replace(/^\+/, "")})
          </div>
        )}
        <small>
          {price === null
            ? "시장 데이터 미연결"
            : `${new Date(product.asOf).toLocaleTimeString("ko-KR", {
                timeZone: "Asia/Seoul",
              })} 기준 · 1좌`}
        </small>
      </header>
      <nav className="issue-tabs" aria-label="기업 상세 메뉴">
        {["홈", "차트", "뉴스·공시", "재무", "공개서류"].map((t) => (
          <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </nav>
      {(tab === "홈" || tab === "차트") && (
        <QuoteChart product={product} period={period} onPeriod={onPeriod} />
      )}
      {tab === "홈" && (
        <section className="issue-section">
          <h2>발행기업과 상품</h2>
          <dl className="source-fields">
            <div>
              <dt>발행기업</dt>
              <dd>{issuer}</dd>
            </div>
            <div>
              <dt>상품명</dt>
              <dd>{name}</dd>
            </div>
          </dl>
          <SourceFields
            fields={fields.filter((f) =>
              ["사업목적", "자금사용계획", "주요위험"].includes(f.label),
            )}
          />
        </section>
      )}
      {tab === "홈" && tradingConditions}
      {tab === "뉴스·공시" && (
        <section className="issue-section">
          <h2>기업 뉴스·공시</h2>
          <div className="issue-periods">
            {["뉴스", "공시"].map((t) => (
              <button
                key={t}
                aria-pressed={newsType === t}
                onClick={() => setNewsType(t)}
              >
                {t}
              </button>
            ))}
          </div>
          {updates.map((n) => (
            <details className="news-entry" key={n.type + n.title}>
              <summary>
                <small>
                  {n.type} · {n.date}
                </small>
                <strong>{n.title}</strong>
              </summary>
              <p>{n.body}</p>
              <small>{n.source}</small>
            </details>
          ))}
          {!updates.length && <p>공개된 소식이 없습니다.</p>}
        </section>
      )}
      {tab === "재무" && (
        <section className="issue-section">
          <h2>기업 재무제표</h2>
          <p className="issue-note">{product.basis}</p>
          <SourceFields fields={financial} />
        </section>
      )}
      {tab === "공개서류" && (
        <section className="issue-section">
          <h2>투자자 공개서류</h2>
          <PublicDocuments fields={fields} />
        </section>
      )}
      <div className="issue-order">
        {guidedOrder && <div className="demo-guide-inline" />}
        {tradingStatus && <p className="issue-note">{tradingStatus}</p>}
        <div className="order-sides">
          <button disabled={ordersDisabled} onClick={() => onOrder("order")}>
            매수
          </button>
          <button disabled={ordersDisabled} onClick={() => onOrder("sell")}>
            매도
          </button>
        </div>
      </div>
    </main>
  );
}
