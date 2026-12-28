import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { details } from "@/features/offering/mocks/details";
import { sourceTerms } from "@/features/offering/mocks/sourceContent";
import { showcaseSecurity } from "@/features/offering/mocks/showcase";
import {
  ReviewerLifecycleGuide,
  reviewerBuy,
  reviewerSell,
} from "@/shared/ReviewerLifecycleGuide";
import {
  getTradableSecurity,
  listTradableSecurities,
} from "../api/tradableSecurities";
import { useTokenList } from "../hooks/useTokenList";
import { presentationSecurity } from "@/shared/api/presentationOfferings";
import { wattOn } from "@/shared/api/wattOn";
import { useMtsRead } from "@/shared/api/useMtsRead";
import {
  ReadPages,
  ReadState,
  useReadPage,
} from "@/shared/components/ReadState";
import { Icon } from "@/shared/components/Icon";
import {
  formatBasisPoints,
  formatInteger,
  formatWon,
} from "@/shared/lib/money";

import OrderTicket from "./OrderTicket";
import IssuerDetail from "./IssuerDetail";
import { mockProduct } from "../mocks/productQuotes";
import type { Period } from "../mocks/productQuotes";
import type { OrderInput } from "../api/orders";

const statusLabels = {
  OPEN: "거래 가능",
  NOT_OPEN: "거래 전",
  SUSPENDED: "거래 정지",
  CLOSED: "거래 종료",
};

export function TradableSecurityList({ search = "" }: { search?: string }) {
  const { page, setPage } = useReadPage("securityPage");
  const { navigate } = useTokenList();
  const router = useNavigate();
  const query = useMtsRead(["securities", page], (token, signal) =>
    listTradableSecurities(token, page, signal),
  );
  if (!query.data) {
    return (
      <ReadState
        pending={query.isPending}
        error={query.error}
        onLogin={() => navigate("auth")}
        onRetry={() => void query.refetch()}
        missing="거래 가능 종목 목록을 찾을 수 없어요."
      />
    );
  }
  const rows = query.data.items.filter((item) =>
    (item.securityId === wattOn.securityId
      ? `${wattOn.name} ㈜왓온 ${item.securityId}`
      : item.securityId
    )
      .toLowerCase()
      .includes(search.trim().toLowerCase()),
  );
  return (
    <>
      <ol>
        {rows.map((item, index) => (
          <li key={item.securityId}>
            <button
              onClick={() =>
                void router(`/products/${item.securityId}`, {
                  state: { fromTradingList: true },
                })
              }
            >
              <b className="token-no">{page * query.data.size + index + 1}</b>
              <span className="token-name">
                <strong>
                  {presentationSecurity(item.securityId)?.name ??
                    (item.securityId === wattOn.securityId
                      ? wattOn.name
                      : `종목 ${item.securityId.slice(0, 8)}…${item.securityId.slice(-4)}`)}
                </strong>
                <small>{statusLabels[item.tradingStatus]}</small>
              </span>
              <span className="token-value">
                <Icon name="chevron" size={16} />
              </span>
            </button>
          </li>
        ))}
      </ol>
      {!rows.length && (
        <p className="token-empty" role="status">
          조회된 거래 가능 종목이 없어요.
        </p>
      )}
      <ReadPages {...query.data} setPage={setPage} />
    </>
  );
}

function securityPresentation(id: string, period: Period, asOf: number) {
  const showcase = showcaseSecurity(id);
  const product =
    presentationSecurity(id) ?? (id === wattOn.securityId ? wattOn : null);
  const terms = sourceTerms.find((item) => item.id === product?.mockId);
  const offering = terms && details[terms.id];
  const sample =
    terms?.id === "WO202" ? mockProduct("WC202", period, asOf) : undefined;
  const quote =
    sample ??
    (showcase?.stage === "3"
      ? (mockProduct(`WC${id.slice(-3)}`, period, asOf) ??
        mockProduct("WC202", period, asOf))
      : undefined);

  return {
    id: terms?.id ?? `${id.slice(0, 8)}…${id.slice(-4)}`,
    issuer: showcase?.company ?? terms?.issuer ?? "투자계약증권",
    name: showcase?.title ?? terms?.name ?? `종목 ${id.slice(0, 8)}`,
    category:
      showcase?.category ?? sample?.category ?? terms?.category ?? "종목",
    price: quote?.price ?? null,
    change: quote?.change ?? BigInt(0),
    rate: quote?.rate ?? BigInt(0),
    asOf,
    points: quote?.points ?? [],
    updates: sample?.updates ?? [],
    basis: sample?.basis ?? offering?.company.financialsUnit ?? "",
    fields:
      sample?.fields ??
      (offering
        ? [
            {
              section: "business_plan",
              doc: "사업계획서 요약",
              label: "사업목적",
              value: offering.business.targetBody,
            },
            {
              section: "business_plan",
              doc: "사업계획서 요약",
              label: "자금사용계획",
              value: offering.deal.uses
                .map(([label, amount]) => `${label} ${amount}`)
                .join(" · "),
            },
            {
              section: "business_plan",
              doc: "사업계획서 요약",
              label: "주요위험",
              value: offering.risk.remember,
            },
            ...offering.company.financials.map(([year, sales, profit]) => ({
              section: "financial_statements",
              doc: "기업 실적 요약",
              label: `${year}년`,
              value: `매출 ${sales} · 영업이익 ${profit}`,
            })),
            {
              section: "investment_draft",
              doc: "투자계약 조건 요약",
              label: "이익 배분",
              value: offering.deal.shareBody,
            },
          ]
        : []),
  };
}

export function TradableSecurityDetail({ id }: { id: string }) {
  const { navigate, backToList, asOf, favorites, toggleFavorite } =
    useTokenList();
  const router = useNavigate();
  const [params] = useSearchParams();
  const guide = params.get("guide");
  const guided = guide === reviewerSell || guide === reviewerBuy;
  const goBack = guided
    ? () => void router(`/assets?guide=${reviewerSell}`)
    : backToList;
  const query = useMtsRead(["security", id], (token, signal) =>
    getTradableSecurity(token, id, signal),
  );
  const security = query.data;
  const [side, setSide] = useState<OrderInput["side"] | null>(null);
  const [period, setPeriod] = useState<Period>("1일");

  if (!security || query.isError) {
    return (
      <main className="products-page">
        <div className="tall-bar">
          <button aria-label="뒤로 가기" onClick={goBack}>
            <Icon name="back" size={24} />
          </button>
        </div>
        <ReadState
          pending={query.isPending}
          error={query.error}
          onLogin={() => navigate("auth")}
          onRetry={() => void query.refetch()}
          missing="거래 종목을 찾을 수 없어요."
        />
      </main>
    );
  }

  const canTrade = security.tradingStatus === "OPEN";
  const product = securityPresentation(id, period, asOf);
  const favoriteId =
    presentationSecurity(id)?.mockId ??
    (id === wattOn.securityId ? wattOn.mockId : id);
  return (
    <>
      <IssuerDetail
        product={product}
        period={period}
        onPeriod={setPeriod}
        onBack={goBack}
        onOrder={(kind) => setSide(kind === "order" ? "BUY" : "SELL")}
        ordersDisabled={!canTrade}
        guidedOrder={guided}
        tradingStatus={
          canTrade ? undefined : statusLabels[security.tradingStatus]
        }
        favorite={favorites.includes(favoriteId)}
        onFavorite={() => toggleFavorite(favoriteId)}
        tradingConditions={
          <section className="issue-section" aria-label="거래 조건">
            <h2>거래 조건</h2>
            <dl className="source-fields">
              <div>
                <dt>거래 상태</dt>
                <dd>{statusLabels[security.tradingStatus]}</dd>
              </div>
              <div>
                <dt>최소 주문 수량</dt>
                <dd>
                  {formatInteger(
                    BigInt(security.orderConditions.minimumQuantity),
                  )}
                  좌
                </dd>
              </div>
              <div>
                <dt>최소 지정가</dt>
                <dd>
                  {formatWon(
                    BigInt(security.orderConditions.minimumLimitPrice),
                  )}
                </dd>
              </div>
              <div>
                <dt>수수료율</dt>
                <dd>{formatBasisPoints(BigInt(security.feeRateBps))}</dd>
              </div>
            </dl>
          </section>
        }
      />
      {canTrade && side && (
        <OrderTicket
          security={security}
          side={side}
          onClose={() => setSide(null)}
        />
      )}
      {guided && (
        <ReviewerLifecycleGuide
          step={
            side
              ? side === "SELL"
                ? "sell"
                : "buy"
              : guide === reviewerSell
                ? "sell"
                : "buy"
          }
        />
      )}
    </>
  );
}
