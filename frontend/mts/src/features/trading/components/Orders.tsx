import { useState } from "react";
import { amountForUnits, formatInteger, formatWon } from "@/shared/lib/money";
import { useTokenList } from "../hooks/useTokenList";
import "@/features/account/components/assets.css";
import "./orders.css";

const types = [
  ["orders", "주문"],
  ["executions", "체결"],
] as const;
const orderTime = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  month: "numeric",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function stamp(time: number) {
  const parts = orderTime.formatToParts(time);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((entry) => entry.type === type)?.value;
  return `${part("month")}.${part("day")} ${part("hour")}:${part("minute")}`;
}

export default function Orders() {
  const {
    navigate,
    products,
    orderDemo: { orders },
  } = useTokenList();
  const [tab, setTab] = useState<(typeof types)[number][0]>("orders");
  const showOrders = tab === "orders";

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
        {types.map(([id, label]) => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            aria-pressed={tab === id}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </div>
      {!orders.length ? (
        <p className="asset-empty">
          아직 {showOrders ? "주문" : "체결"} 내역이 없어요.
        </p>
      ) : (
        <ul className="order-list">
          {orders.map((order) => {
            const buy = order.side === "order";
            const quantity = BigInt(order.quantity);
            const unitPrice = BigInt(order.unitPrice);
            const issuer =
              products.find((product) => product.id === order.productId)
                ?.issuer ?? order.productId;
            return (
              <li key={order.id}>
                <div className="order-row">
                  <span className={`order-side ${buy ? "buy" : "sell"}`}>
                    {buy ? "매수" : "매도"}
                  </span>
                  <span className="order-main">
                    <strong>{issuer}</strong>
                    <small>
                      {stamp(order.at)} · {formatInteger(quantity)}토큰 ×{" "}
                      {formatWon(unitPrice)}
                    </small>
                  </span>
                  <span className="order-state">
                    {showOrders ? (
                      <>
                        <b>체결 완료</b>
                        <small>체결 {formatInteger(quantity)} · 미체결 0</small>
                      </>
                    ) : (
                      <>
                        <b>{formatWon(amountForUnits(quantity, unitPrice))}</b>
                        <small>결제 완료 · 권리 이전 확정</small>
                      </>
                    )}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <p className="asset-note">
        모의 주문은 접수 즉시 체결돼요. 미체결 주문이 있을 때만 취소할 수
        있어요.
      </p>
    </main>
  );
}
