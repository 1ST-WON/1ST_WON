import {
  presentationEnabled,
  presentationOfferings,
} from "@/shared/api/presentationOfferings";
import LiveDistributions from "./LiveDistributions";
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { formatInteger, formatWon } from "@/shared/lib/money";
import { useTokenList } from "@/features/trading/hooks/useTokenList";
import { payoutDay } from "@/features/trading/mocks/payoutDemo";
import type { PayoutAction } from "@/features/trading/mocks/payoutDemo";
import "./assets.css";
import "@/features/trading/components/orders.css";

const tabs = [
  ["distributions", "분배"],
  ["extinguishments", "권리 소멸"],
] as const;
const payment = {
  PENDING: "지급 대기",
  PAID: "지급 완료",
  ZERO_AMOUNT: "지급 대상 없음",
  FAILED: "지급 실패",
};
const actionMessage: Record<PayoutAction, string> = {
  distribute: "보유 토큰의 분배를 산정했어요.",
  pay: "분배금이 지급됐어요.",
  extinguish: "보유 토큰이 소각됐어요.",
};

export default function Payouts() {
  const [params] = useSearchParams();
  const securityId =
    params.get("securityId") ||
    (presentationEnabled
      ? presentationOfferings.find((item) => item.action === "distribution")
          ?.securityId
      : null);
  return securityId ? (
    <LiveDistributions securityId={securityId} />
  ) : (
    <DemoPayouts />
  );
}

function DemoPayouts() {
  const {
    navigate,
    notify,
    products,
    orderDemo: { payouts, applyPayout },
  } = useTokenList();
  const [tab, setTab] = useState<(typeof tabs)[number][0]>("distributions");
  const showDistributions = tab === "distributions";
  const { distributions, extinguishments } = payouts;
  const issuer = (id: string) =>
    products.find((product) => product.id === id)?.issuer ?? id;

  function run(action: PayoutAction) {
    notify(applyPayout(action) ?? actionMessage[action]);
  }

  return (
    <main className="asset-page order-page" aria-label="분배·권리 소멸 내역">
      <div className="asset-head order-head">
        <h1>분배·권리 소멸</h1>
        <button className="asset-link" onClick={() => navigate("assets")}>
          국내잔고
        </button>
      </div>
      <div
        className="asset-seg order-tabs"
        role="tablist"
        aria-label="내역 종류"
      >
        {tabs.map(([id, label]) => (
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
      {payouts[tab].length === 0 ? (
        <p className="asset-empty">
          아직 {showDistributions ? "분배" : "권리 소멸"} 내역이 없어요.
        </p>
      ) : (
        <ul className="order-list">
          {showDistributions
            ? distributions.map((row) => (
                <li key={row.id}>
                  <div className="order-row">
                    <span className="order-main">
                      <strong>{issuer(row.securityId)}</strong>
                      <small>
                        기준일 {payoutDay(row.recordAt)} · 보유{" "}
                        {formatInteger(BigInt(row.eligibleQuantity))}토큰
                      </small>
                    </span>
                    <span className="order-state">
                      <b>{formatWon(BigInt(row.payableAmount))}</b>
                      <small>{payment[row.status]}</small>
                    </span>
                  </div>
                </li>
              ))
            : extinguishments.map((row) => (
                <li key={row.securityId}>
                  <div className="order-row">
                    <span className="order-main">
                      <strong>{issuer(row.securityId)}</strong>
                      <small>{payoutDay(row.at)} 소멸</small>
                    </span>
                    <span className="order-state">
                      <b>{formatInteger(BigInt(row.quantity))}토큰</b>
                      <small>소각·계좌부 대사 완료</small>
                    </span>
                  </div>
                </li>
              ))}
        </ul>
      )}
      <div className="payout-demo">
        <p>데모 도구</p>
        {showDistributions ? (
          <>
            <button onClick={() => run("distribute")}>분배 기준일 도래</button>
            <button onClick={() => run("pay")}>분배금 지급 처리</button>
          </>
        ) : (
          <button onClick={() => run("extinguish")}>사업 종료·소각 처리</button>
        )}
      </div>
      <p className="asset-note">
        분배금은 보유 토큰의 평균 매입 단가 3%로 계산한 모의 금액이에요. 소각은
        지급이 끝난 뒤에만 할 수 있어요.
      </p>
    </main>
  );
}
