import { useSearchParams } from "react-router-dom";
import { formatInteger, formatWon } from "@/shared/lib/money";
import {
  ReadPages,
  ReadState,
  useReadPage,
} from "@/shared/components/ReadState";
import { useMtsRead } from "@/shared/api/useMtsRead";
import { GuideNext } from "@/shared/MtsDemoGuide";
import {
  ReviewerLifecycleGuide,
  ReviewerTradeNext,
  reviewerBuy,
  reviewerSell,
} from "@/shared/ReviewerLifecycleGuide";
import { getOrder, listOrders } from "../api/orders";
import type { InvestorOrder } from "../api/orders";
import { useTokenList } from "../hooks/useTokenList";
import { ExecutionDetail, ExecutionList } from "./Executions";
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
  const [params, setParams] = useSearchParams();
  const guide = params.get("guide");
  const reviewing = guide === reviewerSell || guide === reviewerBuy;
  const receiptId = reviewing ? params.get("receipt") : null;
  const securityId = params.get("securityId");
  const tradeId = params.get("trade");
  const tab =
    tradeId || params.get("tab") === "executions" ? "executions" : "orders";
  const id = tab === "orders" ? params.get("order") : null;
  const reviewingReceipt = Boolean(receiptId && id === receiptId && securityId);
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
  const canContinue =
    detail.data?.status !== "REJECTED" && detail.data?.status !== "CANCELLED";

  function selectOrder(orderId?: string) {
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (orderId) next.set("order", orderId);
      else next.delete("order");
      return next;
    });
  }

  function selectExecution(id?: string) {
    setParams((current) => {
      const next = new URLSearchParams(current);
      next.delete("order");
      next.set("tab", "executions");
      if (id) next.set("trade", id);
      else next.delete("trade");
      return next;
    });
  }

  function switchTab(nextTab: "orders" | "executions") {
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.delete("order");
        next.delete("trade");
        if (nextTab === "orders") next.delete("tab");
        else next.set("tab", nextTab);
        return next;
      },
      { replace: true },
    );
  }

  const onLogin = () => navigate("auth");
  if (tradeId)
    return <ExecutionDetail id={tradeId} onBack={() => selectExecution()} />;
  if (id)
    return (
      <main className="asset-page order-page" aria-label="주문 상세">
        <div className="asset-head order-head">
          <h1>주문 상세</h1>
          <button className="asset-link" onClick={() => selectOrder()}>
            주문 내역
          </button>
        </div>
        {reviewingReceipt && <div className="demo-guide-inline" />}
        {detail.data && !detail.isError ? (
          <dl className="asset-sum">
            <div>
              <dt>주문 번호</dt>
              <dd>{detail.data.orderId}</dd>
            </div>
            <div
              data-reviewer-order-reservation={
                detail.data.reservedCash == null &&
                detail.data.reservedQuantity == null
                  ? ""
                  : undefined
              }
            >
              <dt>주문 상태</dt>
              <dd>{statusLabels[detail.data.status]}</dd>
            </div>
            {detail.data.limitPrice != null && (
              <div>
                <dt>1토큰당 지정가</dt>
                <dd>{formatWon(BigInt(detail.data.limitPrice))}</dd>
              </div>
            )}
            {detail.data.estimatedFee != null && (
              <div>
                <dt>예상 수수료</dt>
                <dd>{formatWon(BigInt(detail.data.estimatedFee))}</dd>
              </div>
            )}
            <div>
              <dt>체결 수량</dt>
              <dd>{units(detail.data.filledQuantity)}토큰</dd>
            </div>
            <div>
              <dt>미체결 수량</dt>
              <dd>{units(detail.data.remainingQuantity)}토큰</dd>
            </div>
            {detail.data.reservedCash != null && (
              <div
                data-reviewer-order-reservation={
                  guide === reviewerBuy ? "" : undefined
                }
              >
                <dt>예약 금액</dt>
                <dd>{formatWon(BigInt(detail.data.reservedCash))}</dd>
              </div>
            )}
            {detail.data.reservedQuantity != null && (
              <div
                data-reviewer-order-reservation={
                  guide === reviewerSell ? "" : undefined
                }
              >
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
        {detail.data && !detail.isError && (
          <GuideNext
            after={params.get("guide") === "wo202-sell" ? "sell" : "buy"}
          />
        )}
        {reviewingReceipt && securityId && detail.data && !detail.isError && (
          <>
            {canContinue && (
              <ReviewerTradeNext
                selling={guide === reviewerSell}
                securityId={securityId}
              />
            )}
            <ReviewerLifecycleGuide
              step={guide === reviewerSell ? "sellDetail" : "buyDetail"}
              canContinue={canContinue}
            />
          </>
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
          onClick={() => switchTab("orders")}
        >
          주문
        </button>
        <button
          role="tab"
          aria-selected={tab === "executions"}
          aria-pressed={tab === "executions"}
          onClick={() => switchTab("executions")}
        >
          체결
        </button>
      </div>
      {tab === "executions" ? (
        <ExecutionList onSelect={selectExecution} />
      ) : list.data && !list.isError ? (
        <>
          {receiptId && <div className="demo-guide-inline" />}
          {list.data.items.length ? (
            <ul className="order-list">
              {list.data.items.map((order) => (
                <li key={order.orderId}>
                  <button
                    className="asset-row order-row"
                    data-reviewer-order-receipt={
                      receiptId === order.orderId ? "" : undefined
                    }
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
          {receiptId && <ReviewerLifecycleGuide step="orderList" />}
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
