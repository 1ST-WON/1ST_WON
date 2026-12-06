import { useState } from "react";
import { Artwork } from "@/shared/components/Artwork";
import { Icon } from "@/shared/components/Icon";
import {
  absoluteAmount,
  addAmount,
  amountChange,
  amountForUnits,
  averageUnitPrice,
  dayValueChange,
  formatInteger as num,
  formatUsdCents,
  formatWon,
  percentageText,
  wonFromUsdCents,
} from "@/shared/lib/money";
import { useTokenList } from "@/features/trading/hooks/useTokenList";
import { useOfferingDemo } from "@/features/offering/hooks/offeringContext";
import { applicationAmounts } from "@/features/offering/mocks/offerings";
import "./assets.css";

const zero = BigInt(0);
const exchangeRate = BigInt(1450);
const holdings = [
  {
    id: "TSLA",
    name: "테슬라",
    logo: "tesla",
    market: "해외주식",
    qty: BigInt(2),
    avg: BigInt(43000),
    price: BigInt(39277),
    usd: true,
    day: BigInt(552),
  },
  {
    id: "005930",
    name: "삼성전자",
    logo: "samsung",
    market: "국내주식",
    qty: BigInt(10),
    avg: BigInt(158000),
    price: BigInt(214000),
    usd: false,
    day: BigInt(-70),
  },
  {
    id: "316140",
    name: "우리금융지주",
    logo: "woori",
    market: "국내주식",
    qty: BigInt(100),
    avg: BigInt(17700),
    price: BigInt(29350),
    usd: false,
    day: BigInt(-249),
  },
];
const colors = ["#2b6df2", "#2fc08a", "#f5b324", "#a259ff", "#ff6b81"];
const groups = ["해외주식", "국내주식"];
type SampleHolding = (typeof holdings)[number];

function asWon(holding: SampleHolding, amount: bigint) {
  return holding.usd ? wonFromUsdCents(amount, exchangeRate) : amount;
}

const value = (holding: SampleHolding) =>
  asWon(holding, amountForUnits(holding.qty, holding.price));
const cost = (holding: SampleHolding) =>
  asWon(holding, amountForUnits(holding.qty, holding.avg));
const sign = (amount: bigint) =>
  amount > zero ? "+" : amount < zero ? "-" : "";
const tone = (amount: bigint) =>
  amount > zero ? "up" : amount < zero ? "down" : "";
const pct = (part: bigint, total: bigint) =>
  percentageText(absoluteAmount(part), absoluteAmount(total), true) + "%";

function Seg<T extends string>({
  label,
  value,
  onChange,
  items,
}: {
  label: string;
  value: T;
  onChange: (value: T) => void;
  items: [T, string][];
}) {
  return (
    <div className="asset-seg" role="group" aria-label={label}>
      {items.map(([id, text]) => (
        <button
          key={id}
          aria-pressed={value === id}
          onClick={() => onChange(id)}
        >
          {text}
        </button>
      ))}
    </div>
  );
}
function Help({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button className="asset-help" aria-label={label} onClick={onClick}>
      ?
    </button>
  );
}

export default function MyAssets() {
  const {
    navigate,
    notify,
    products,
    orderDemo: { account },
  } = useTokenList();
  const { items, applications } = useOfferingDemo();
  const [mix, setMix] = useState(false);
  const [detail, setDetail] = useState(false);
  const [mode, setMode] = useState<"value" | "price">("value");
  const [cur, setCur] = useState<"krw" | "usd">("krw");
  const stockValue = holdings.reduce(
    (sum, holding) => addAmount(sum, value(holding)),
    zero,
  );
  const stockCost = holdings.reduce(
    (sum, holding) => addAmount(sum, cost(holding)),
    zero,
  );
  const held = Array.from(account.holdings, ([id, position]) => ({
    id,
    ...position,
    issuer: products.find((product) => product.id === id)?.issuer ?? id,
  }));
  const heldTotal = held.reduce(
    (sum, position) => addAmount(sum, position.cost),
    zero,
  );
  const subTotal = addAmount(
    heldTotal,
    addAmount(account.reservedCash, account.paidCash),
  );
  const total = addAmount(
    addAmount(stockValue, subTotal),
    account.availableCash,
  );
  const principal = addAmount(stockCost, subTotal);
  const gain = amountChange(stockValue, stockCost);
  const day = holdings.reduce(
    (sum, holding) =>
      addAmount(sum, dayValueChange(value(holding), holding.day)),
    zero,
  );
  const mixRows: [string, bigint][] = holdings.map((holding) => [
    holding.name,
    value(holding),
  ]);
  if (subTotal > zero) mixRows.push(["투자계약증권", subTotal]);

  const money = (holding: SampleHolding, amount: bigint) =>
    holding.usd && cur === "usd"
      ? formatUsdCents(amount)
      : formatWon(asWon(holding, amount));
  const delta = (holding: SampleHolding, amount: bigint) =>
    sign(amount) +
    (holding.usd && cur === "usd"
      ? formatUsdCents(absoluteAmount(amount))
      : num(asWon(holding, absoluteAmount(amount))));

  return (
    <main className="asset-page" aria-label="내 자산">
      <h1 className="asset-sr">내 자산</h1>
      <section className="asset-top">
        <p className="asset-label">
          내 자산{" "}
          <Help
            label="내 자산 설명"
            onClick={() =>
              notify(
                "내 자산은 보유 종목 평가금, 투자계약증권 청약금, 주문 가능 예수금을 더한 금액이에요.",
              )
            }
          />
        </p>
        <strong className="asset-total">{num(total)}원</strong>
        <p className="asset-fee">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="11" fill="#2b6df2" />
            <path
              d="m7 12.4 3.4 3.3L17 9"
              fill="none"
              stroke="#fff"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          예상 수수료·세금 포함
        </p>
        <dl className="asset-sum">
          <div>
            <dt>원금</dt>
            <dd>{num(principal)}원</dd>
          </div>
          <div>
            <dt>총 손익</dt>
            <dd className={tone(gain)}>
              {sign(gain)}
              {num(absoluteAmount(gain))}원 ({pct(gain, principal)})
            </dd>
          </div>
          <div>
            <dt>
              주문 가능 금액{" "}
              <Help
                label="주문 가능 금액 설명"
                onClick={() =>
                  notify("예수금에서 청약 증거금 예약분을 뺀 금액이에요.")
                }
              />
            </dt>
            <dd>{formatWon(account.availableCash)}</dd>
          </div>
          <div>
            <dt>
              출금 가능 금액{" "}
              <Help
                label="출금 가능 금액 설명"
                onClick={() =>
                  notify(
                    "계좌에서 바로 출금할 수 있는 금액이에요. 청약 증거금으로 예약된 금액은 빼요.",
                  )
                }
              />
            </dt>
            <dd>{formatWon(account.withdrawableCash)}</dd>
          </div>
          {account.reservedCash > zero && (
            <div>
              <dt>청약 증거금 예약</dt>
              <dd>{formatWon(account.reservedCash)}</dd>
            </div>
          )}
          <div>
            <dt>
              일간 수익{" "}
              <Help
                label="일간 수익 설명"
                onClick={() =>
                  notify("일간 수익은 전일 대비 보유 종목 평가금의 변화예요.")
                }
              />
            </dt>
            <dd className={tone(day)}>
              {sign(day)}
              {num(absoluteAmount(day))}원 ({pct(day, amountChange(total, day))}
              )
            </dd>
          </div>
        </dl>
        <button
          className="asset-mix-toggle"
          aria-expanded={mix}
          onClick={() => setMix((m) => !m)}
        >
          <i className="asset-donut" aria-hidden="true" />
          <span>투자 비중 보기</span>
          <Icon name="chevron" size={18} />
        </button>
        {mix && (
          <div className="asset-mix">
            <div className="asset-bar" role="img" aria-label="투자 비중">
              {mixRows.map(([label, v], i) => (
                <i
                  key={label}
                  style={{
                    width: pct(v, total),
                    background: colors[i % colors.length],
                  }}
                />
              ))}
            </div>
            <ul>
              {mixRows.map(([label, v], i) => (
                <li key={label}>
                  <i style={{ background: colors[i % colors.length] }} />
                  <span>{label}</span>
                  <b>{pct(v, total)}</b>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <div className="asset-band" aria-hidden="true" />

      <section className="asset-holdings">
        <div className="asset-head">
          <h2>보유 종목</h2>
          <span className="asset-head-links">
            <button className="asset-link" onClick={() => navigate("orders")}>
              주문·체결
            </button>
            <button className="asset-link" onClick={() => navigate("payouts")}>
              분배·소멸
            </button>
            <button
              className="asset-link"
              onClick={() => notify("보기 설정은 준비 중이에요.")}
            >
              보기 설정
            </button>
          </span>
        </div>
        <div className="asset-tools">
          <button
            className="asset-chip"
            aria-pressed={detail}
            onClick={() => setDetail((d) => !d)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="currentColor"
                d="M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1m1 2v3h14V7zm0 5v5h14v-5z"
              />
            </svg>
            자세히 보기
          </button>
          <div className="asset-tools-right">
            <Seg
              label="표시 기준"
              value={mode}
              onChange={setMode}
              items={[
                ["price", "현재가"],
                ["value", "평가금"],
              ]}
            />
            <Seg
              label="통화"
              value={cur}
              onChange={setCur}
              items={[
                ["usd", "$"],
                ["krw", "원"],
              ]}
            />
          </div>
        </div>

        {groups.map((group) => (
          <div key={group} className="asset-group">
            <h3>{group}</h3>
            <ul>
              {holdings
                .filter((h) => h.market === group)
                .map((h) => {
                  const shown =
                    mode === "value" ? amountForUnits(h.qty, h.price) : h.price;
                  const diff =
                    mode === "value"
                      ? amountForUnits(h.qty, amountChange(h.price, h.avg))
                      : amountChange(h.price, h.avg);
                  return (
                    <li key={h.id}>
                      <button
                        className="asset-row"
                        onClick={() =>
                          notify(`${h.name} 상세 화면은 준비 중이에요.`)
                        }
                      >
                        <Artwork name={h.logo} className="asset-logo" />
                        <span className="asset-name">
                          <strong>{h.name}</strong>
                          <small>
                            {num(h.qty)}주
                            {detail ? ` · 평균 ${money(h, h.avg)}` : ""}
                          </small>
                        </span>
                        <span className="asset-amount">
                          <strong>{money(h, shown)}</strong>
                          <small className={tone(diff)}>
                            {delta(h, diff)} (
                            {pct(amountChange(h.price, h.avg), h.avg)})
                          </small>
                        </span>
                      </button>
                    </li>
                  );
                })}
            </ul>
          </div>
        ))}

        <div className="asset-group">
          <h3>
            투자계약증권{" "}
            <button
              className="asset-link small"
              onClick={() => navigate("subscriptions")}
            >
              청약 내역
            </button>
          </h3>
          {held.length > 0 && (
            <ul>
              {held.map((h) => (
                <li key={h.id}>
                  <button
                    className="asset-row"
                    onClick={() => navigate("products/" + h.id)}
                  >
                    <span className="asset-logo asset-sub-logo">
                      <Icon name="token" size={22} />
                    </span>
                    <span className="asset-name">
                      <strong>{h.issuer}</strong>
                      <small>
                        {num(h.quantity)}토큰 · 평균{" "}
                        {num(averageUnitPrice(h.cost, h.quantity))}원
                      </small>
                    </span>
                    <span className="asset-amount">
                      <strong>{num(h.cost)}원</strong>
                      <small>모의 매수</small>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {!applications.length && !held.length ? (
            <p className="asset-empty">아직 청약·매수한 내역이 없어요.</p>
          ) : (
            <ul>
              {applications.map((record) => {
                const item = items.find(
                  (entry) => entry.id === record.productId,
                );
                if (!item) return null;
                const { quantity, total, allocated, paid } = applicationAmounts(
                  item,
                  record,
                );
                return (
                  <li key={item.id}>
                    <button
                      className="asset-row"
                      onClick={() => navigate("subscriptions/" + item.id)}
                    >
                      <span className="asset-logo asset-sub-logo">
                        <img
                          src={`${import.meta.env.BASE_URL}${item.detail.image}`}
                          alt=""
                        />
                      </span>
                      <span className="asset-name">
                        <strong>{item.issuer}</strong>
                        <small>
                          {num(quantity)}
                          {item.unitLabel}
                        </small>
                      </span>
                      <span className="asset-amount">
                        <strong>
                          {formatWon(record.settled ? paid : total)}
                        </strong>
                        <small>
                          {record.settled
                            ? allocated > zero
                              ? `배정 ${num(allocated)}${item.unitLabel} · 납입 완료`
                              : "미배정 · 전액 환불"
                            : "접수"}
                        </small>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <p className="asset-note">
          모의 자산 화면입니다. 보유 종목은 예시이고, 투자계약증권은 이 화면에서
          한 모의 청약·매수 내역이에요. 해외 종목은 1달러를 1,450원으로
          계산했어요.
        </p>
      </section>
    </main>
  );
}
