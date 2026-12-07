import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { formatInteger, formatWon } from "@/shared/lib/money";
import {
  ReadPages,
  ReadState,
  useReadPage,
} from "@/shared/components/ReadState";
import { useMtsRead } from "@/shared/api/useMtsRead";
import { getOrder, listOrders } from "../api/orders";
import type { InvestorOrder } from "../api/orders";
import { useTokenList } from "../hooks/useTokenList";
import "@/features/account/components/assets.css";
import "./orders.css";

const statusLabels: Record<InvestorOrder["status"], string> = {
  RECEIVED: "접수",
  ROUTING: "전송 중",
  OPEN: "접수 완료",
  PARTIALLY_FILLED: "부분 체결",
  FILLED: "체결 완료",
  CANCEL_PENDING: "취소 대기",
  CANCELLED: "취소 완료",
  REJECTED: "주문 거절",
};

const units = (value: string) => formatInteger(BigInt(value));

export default function Orders() {
  const { navigate } = useTokenList();
  const [tab, setTab] = useState<"orders" | "executions">("orders");
  const [params, setParams] = useSearchParams();
  const id = params.get("order");
  const { page, setPage } = useReadPage();
  const list = useMtsRead(
    ["orders", page],
    (token, signal) => listOrders(token, page, signal),
    tab === "orders" && !id,
  );
  const detail = useMtsRead(
    ["order", id ?? ""],
    (token, signal) => getOrder(token, id ?? "", signal),
    Boolean(id),
  );

  function selectOrder(orderId?: string) {
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (orderId) next.set("order", orderId);
      else next.delete("order");
      return next;
    });
  }

  const onLogin = () => navigate("auth");
  if (id)
    return (
      <main className="asset-page order-page" aria-label="주문 상세">
        <div className="asset-head order-head">
          <h1>주문 상세</h1>
          <button className="asset-link" onClick={() => selectOrder()}>
            주문 내역
          </button>
        </div>
        {detail.data && !detail.isError ? (
          <dl className="asset-sum">
            <div>
              <dt>주문 번호</dt>
              <dd>{detail.data.orderId}</dd>
            </div>
            <div>
              <dt>주문 상태</dt>
              <dd>{statusLabels[detail.data.status]}</dd>
            </div>
            <div>
              <dt>체결 수량</dt>
              <dd>{units(detail.data.filledQuantity)}토큰</dd>
            </div>
            <div>
              <dt>미체결 수량</dt>
              <dd>{units(detail.data.remainingQuantity)}토큰</dd>
            </div>
            {detail.data.reservedCash != null && (
              <div>
                <dt>예약 금액</dt>
                <dd>{formatWon(BigInt(detail.data.reservedCash))}</dd>
              </div>
            )}
            {detail.data.reservedQuantity != null && (
              <div>
                <dt>예약 수량</dt>
                <dd>{units(detail.data.reservedQuantity)}토큰</dd>
              </div>
            )}
          </dl>
        ) : (
          <ReadState
            pending={detail.isPending}
            error={detail.error}
            onLogin={onLogin}
            onRetry={() => void detail.refetch()}
            missing="주문을 찾을 수 없어요."
          />
        )}
      </main>
    );

  return (
    <main className="asset-page order-page" aria-label="주문·체결 내역">
      <div className="asset-head order-head">
        <h1>주문·체결 내역</h1>
        <button className="asset-link" onClick={() => navigate("assets")}>
          국내잔고
        </button>
      </div>
      <div
        className="asset-seg order-tabs"
        role="tablist"
        aria-label="내역 종류"
      >
        <button
          role="tab"
          aria-selected={tab === "orders"}
          aria-pressed={tab === "orders"}
          onClick={() => setTab("orders")}
        >
          주문
        </button>
        <button
          role="tab"
          aria-selected={tab === "executions"}
          aria-pressed={tab === "executions"}
          onClick={() => setTab("executions")}
        >
          체결
        </button>
      </div>
      {tab === "executions" ? (
        <p className="asset-empty">체결 상세 내역 조회는 준비 중이에요.</p>
      ) : list.data && !list.isError ? (
        <>
          {list.data.items.length ? (
            <ul className="order-list">
              {list.data.items.map((order) => (
                <li key={order.orderId}>
                  <button
                    className="asset-row order-row"
                    onClick={() => selectOrder(order.orderId)}
                  >
                    <span className="order-main">
                      <strong>주문 {order.orderId.slice(0, 8)}</strong>
                    </span>
                    <span className="order-state">
                      <b>{statusLabels[order.status]}</b>
                      <small>
                        체결 {units(order.filledQuantity)} · 미체결{" "}
                        {units(order.remainingQuantity)}
                      </small>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="asset-empty">아직 주문 내역이 없어요.</p>
          )}
          <ReadPages {...list.data} setPage={setPage} />
        </>
      ) : (
        <ReadState
          pending={list.isPending}
          error={list.error}
          onLogin={onLogin}
          onRetry={() => void list.refetch()}
          missing="주문 내역을 찾을 수 없어요."
        />
      )}
      <p className="asset-note">
        주문 접수 후 체결이 확정되면 주문 상태가 바뀌어요.
      </p>
    </main>
  );
}
