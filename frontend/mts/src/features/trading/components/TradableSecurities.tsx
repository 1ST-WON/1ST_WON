import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  getTradableSecurity,
  listTradableSecurities,
} from "../api/tradableSecurities";
import { useTokenList } from "../hooks/useTokenList";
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
                  {item.securityId === wattOn.securityId
                    ? wattOn.name
                    : `종목 ${item.securityId.slice(0, 8)}…${item.securityId.slice(-4)}`}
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

export function TradableSecurityDetail({ id }: { id: string }) {
  const { navigate, backToList } = useTokenList();
  const query = useMtsRead(["security", id], (token, signal) =>
    getTradableSecurity(token, id, signal),
  );
  const security = query.data;
  const [side, setSide] = useState<OrderInput["side"] | null>(null);
  return (
    <main className="products-page">
      <div className="tall-bar">
        <button aria-label="뒤로 가기" onClick={backToList}>
          <Icon name="back" size={24} />
        </button>
      </div>
      <div className="issue-heading">
        <h1>투자계약증권 상세</h1>
      </div>
      {security ? (
        <section className="biz-section" aria-label="거래 조건">
          <h2 className="biz-heading">
            {id === wattOn.securityId
              ? wattOn.name
              : `종목 ${security.securityId.slice(0, 8)}`}
          </h2>
          <dl>
            <dt>종목 ID</dt>
            <dd>{security.securityId}</dd>
            <dt>거래 상태</dt>
            <dd>{statusLabels[security.tradingStatus]}</dd>
            <dt>최소 주문 수량</dt>
            <dd>
              {formatInteger(BigInt(security.orderConditions.minimumQuantity))}
              좌
            </dd>
            <dt>최소 지정가</dt>
            <dd>
              {formatWon(BigInt(security.orderConditions.minimumLimitPrice))}
            </dd>
            <dt>수수료율</dt>
            <dd>{formatBasisPoints(BigInt(security.feeRateBps))}</dd>
          </dl>
          <p>
            {id === wattOn.securityId
              ? "시세는 현재 조회할 수 없어요."
              : "종목명과 시세는 현재 조회할 수 없어요."}
          </p>
        </section>
      ) : (
        <ReadState
          pending={query.isPending}
          error={query.error}
          onLogin={() => navigate("auth")}
          onRetry={() => void query.refetch()}
          missing="거래 종목을 찾을 수 없어요."
        />
      )}
      {security?.tradingStatus === "OPEN" && (
        <div className="issue-order">
          <div className="order-sides">
            <button onClick={() => setSide("BUY")}>매수</button>
            <button onClick={() => setSide("SELL")}>매도</button>
          </div>
        </div>
      )}
      {security && side && (
        <OrderTicket
          security={security}
          side={side}
          onClose={() => setSide(null)}
        />
      )}
    </main>
  );
}
