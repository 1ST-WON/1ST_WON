import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Artwork } from "@/shared/components/Artwork";
import { Icon } from "@/shared/components/Icon";
import {
  absoluteAmount,
  addAmount,
  amountChange,
  amountForUnits,
  dayValueChange,
  formatInteger as num,
  formatUsdCents,
  formatWon,
  percentageText,
  wonFromUsdCents,
} from "@/shared/lib/money";
import { useTokenList } from "@/features/trading/hooks/useTokenList";
import { details } from "@/features/offering/mocks/details";
import { showcaseSecurity } from "@/features/offering/mocks/showcase";
import { presentationSecurity } from "@/shared/api/presentationOfferings";
import { wattOn } from "@/shared/api/wattOn";
import { useMtsRead } from "@/shared/api/useMtsRead";
import {
  ReviewerLifecycleGuide,
  reviewerPayout,
  reviewerSell,
} from "@/shared/ReviewerLifecycleGuide";
import {
  ReadPages,
  ReadState,
  useReadPage,
} from "@/shared/components/ReadState";
import { getAccount } from "../api/account";
import { getCashBalance, getPosition, listPositions } from "../api/balances";
import { getDistribution } from "../api/distributions";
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
  const { navigate, notify } = useTokenList();
  const [params] = useSearchParams();
  const selling = params.get("guide") === reviewerSell;
  const reviewingPayout = params.get("guide") === reviewerPayout;
  const payoutSecurity = params.get("securityId") ?? "";
  const payoutRound = params.get("distribution") ?? "";
  const payout = useMtsRead(
    ["distribution", payoutSecurity, payoutRound],
    (token, signal) =>
      getDistribution(token, payoutSecurity, payoutRound, signal),
    reviewingPayout && Boolean(payoutSecurity && payoutRound),
  );
  const paid =
    !payout.isError && payout.data?.paymentStatus === "PAID"
      ? payout.data
      : undefined;
  const { page, setPage } = useReadPage("positionPage");
  const [selected, setSelected] = useState<string | null>(null);
  const account = useMtsRead(["account"], getAccount);
  const accountId =
    account.data?.status === "ACTIVE" ? account.data.accountId : "";
  const cash = useMtsRead(
    ["cash", accountId],
    (token, signal) => getCashBalance(token, accountId, signal),
    Boolean(accountId),
  );
  const positions = useMtsRead(
    ["positions", accountId, page],
    (token, signal) => listPositions(token, accountId, page, signal),
    Boolean(accountId),
  );
  const position = useMtsRead(
    ["position", accountId, selected ?? ""],
    (token, signal) => getPosition(token, accountId, selected ?? "", signal),
    Boolean(accountId && selected),
  );
  const onLogin = () => navigate("auth");
  const balance = cash.isError ? undefined : cash.data;
  const held = positions.isError ? [] : (positions.data?.items ?? []);
  const totalCash =
    balance &&
    addAmount(BigInt(balance.availableAmount), BigInt(balance.reservedAmount));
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
    <main className="asset-page asset-account-page" aria-label="내 자산">
      <h1 className="asset-sr">내 자산</h1>
      {reviewingPayout && <div className="demo-guide-inline" />}
      <section className="asset-top">
        <div
          data-reviewer-payout-balance={
            paid && totalCash !== undefined ? "" : undefined
          }
        >
          <p className="asset-label">
            내 자산{" "}
            <Help
              label="내 자산 설명"
              onClick={() =>
                notify(
                  "예수금은 주문 가능 금액과 예약 금액을 합산해서 표시해요. 아래 일반 주식 평가 정보는 화면 예시예요.",
                )
              }
            />
          </p>
          <strong className="asset-total">
            {totalCash === undefined ? "—" : formatWon(totalCash)}
          </strong>
          <p className="asset-fee">모의 계좌 예수금</p>
          {reviewingPayout && paid && (
            <div className="demo-guide-next">
              <p>지급된 분배금 {formatWon(BigInt(paid.payableAmount))}</p>
              <Link to={`/payouts?${params}`}>분배금 상세 보기</Link>
            </div>
          )}
        </div>
        {reviewingPayout && payout.isError && (
          <ReadState
            pending={false}
            error={payout.error}
            onLogin={onLogin}
            onRetry={() => void payout.refetch()}
            missing="이 계좌의 분배금을 찾을 수 없어요."
          />
        )}
        {!account.data && account.data !== null && (
          <ReadState
            pending={account.isPending}
            error={account.error}
            onLogin={onLogin}
            onRetry={() => void account.refetch()}
            missing="계좌를 찾을 수 없어요."
          />
        )}
        {account.data === null && (
          <p className="asset-empty">
            모의 계좌를 개설하면 잔고를 조회할 수 있어요.
          </p>
        )}
        {account.data && !accountId && (
          <p className="asset-empty">
            계좌가 이용 가능해지면 잔고를 조회할 수 있어요.
          </p>
        )}
        {accountId && !balance && (
          <ReadState
            pending={cash.isPending}
            error={cash.error}
            onLogin={onLogin}
            onRetry={() => void cash.refetch()}
            missing="예수금 잔고를 찾을 수 없어요."
          />
        )}
        <dl className="asset-sum">
          <div>
            <dt>원금 (예시)</dt>
            <dd>{num(stockCost)}원</dd>
          </div>
          <div>
            <dt>총 손익 (예시)</dt>
            <dd className={tone(gain)}>
              {sign(gain)}
              {num(absoluteAmount(gain))}원 ({pct(gain, stockCost)})
            </dd>
          </div>
          <div>
            <dt>
              주문 가능 금액{" "}
              <Help
                label="주문 가능 금액 설명"
                onClick={() =>
                  notify(
                    "예수금에서 주문과 청약에 예약된 금액을 뺀 금액이에요.",
                  )
                }
              />
            </dt>
            <dd>
              {balance ? formatWon(BigInt(balance.availableAmount)) : "—"}
            </dd>
          </div>
          <div>
            <dt>
              출금 가능 금액{" "}
              <Help
                label="출금 가능 금액 설명"
                onClick={() =>
                  notify("계좌에서 바로 출금할 수 있는 금액이에요.")
                }
              />
            </dt>
            <dd>
              {balance ? formatWon(BigInt(balance.withdrawableAmount)) : "—"}
            </dd>
          </div>
          <div>
            <dt>예약 금액</dt>
            <dd>{balance ? formatWon(BigInt(balance.reservedAmount)) : "—"}</dd>
          </div>
          <div>
            <dt>
              일간 수익 (예시){" "}
              <Help
                label="일간 수익 설명"
                onClick={() =>
                  notify("일간 수익은 전일 대비 보유 종목 평가금의 변화예요.")
                }
              />
            </dt>
            <dd className={tone(day)}>
              {sign(day)}
              {num(absoluteAmount(day))}원 (
              {pct(day, amountChange(stockValue, day))})
            </dd>
          </div>
        </dl>
        <button
          className="asset-mix-toggle"
          aria-expanded={mix}
          onClick={() => setMix((m) => !m)}
        >
          <i className="asset-donut" aria-hidden="true" />
          <span>투자 비중 보기 (예시)</span>
          <Icon name="chevron" size={18} />
        </button>
        {mix && (
          <div className="asset-mix">
            <div className="asset-bar" role="img" aria-label="투자 비중">
              {mixRows.map(([label, v], i) => (
                <i
                  key={label}
                  style={{
                    width: pct(v, stockValue),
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
                  <b>{pct(v, stockValue)}</b>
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
            <h3>{group} (예시)</h3>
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
          {accountId && (!positions.data || positions.isError) && (
            <ReadState
              pending={positions.isPending}
              error={positions.error}
              onLogin={onLogin}
              onRetry={() => void positions.refetch()}
              missing="보유 종목을 찾을 수 없어요."
            />
          )}
          {held.length > 0 && (
            <ul>
              {held.map((holding) => {
                const id = holding.securityId;
                const product =
                  presentationSecurity(id) ??
                  (id === wattOn.securityId ? wattOn : null);
                const showcase = showcaseSecurity(id);
                const image = showcase
                  ? `images/${showcase.image}`
                  : product && details[product.mockId].image;
                const issuer = showcase?.company ?? product?.issuer;
                const sellable =
                  BigInt(holding.availableQuantity) > zero &&
                  showcase?.stage !== "4";
                const expanded = selected === id;
                return (
                  <li key={id}>
                    <button
                      className="asset-row"
                      data-reviewer-sellable-holding={
                        selling && sellable ? "" : undefined
                      }
                      aria-expanded={expanded}
                      onClick={() => setSelected(expanded ? null : id)}
                    >
                      <span className="asset-logo asset-sub-logo">
                        {image ? (
                          <img
                            src={`${import.meta.env.BASE_URL}${image}`}
                            alt=""
                          />
                        ) : (
                          <Icon name="token" size={22} />
                        )}
                      </span>
                      <span className="asset-name">
                        <strong>
                          {showcase?.title ??
                            product?.name ??
                            `종목 ${id.slice(0, 8)}…${id.slice(-4)}`}
                        </strong>
                        {issuer && (
                          <small className="asset-issuer">{issuer}</small>
                        )}
                        <small>
                          확정 {num(BigInt(holding.confirmedQuantity))}토큰
                        </small>
                      </span>
                      <span className="asset-amount">
                        <strong>
                          매도 가능 {num(BigInt(holding.availableQuantity))}토큰
                        </strong>
                        <small>
                          예약 {num(BigInt(holding.reservedQuantity))}토큰
                        </small>
                      </span>
                    </button>
                    {expanded &&
                      (position.data && !position.isError ? (
                        <dl className="asset-sum">
                          <div>
                            <dt>확정</dt>
                            <dd>
                              {num(BigInt(position.data.confirmedQuantity))}토큰
                            </dd>
                          </div>
                          <div>
                            <dt>매도 가능</dt>
                            <dd>
                              {num(BigInt(position.data.availableQuantity))}토큰
                            </dd>
                          </div>
                          <div>
                            <dt>예약</dt>
                            <dd>
                              {num(BigInt(position.data.reservedQuantity))}토큰
                            </dd>
                          </div>
                          <div>
                            <dd>
                              {selling ? (
                                <Link
                                  className="asset-link"
                                  to={`/products/${id}?guide=${reviewerSell}`}
                                  data-reviewer-security-detail={
                                    sellable ? "" : undefined
                                  }
                                >
                                  종목 상세
                                </Link>
                              ) : (
                                <button
                                  className="asset-link"
                                  onClick={() => navigate("products/" + id)}
                                >
                                  종목 상세
                                </button>
                              )}
                            </dd>
                          </div>
                        </dl>
                      ) : position.data === null ? (
                        <p className="asset-empty">현재 보유 잔고가 없어요.</p>
                      ) : (
                        <ReadState
                          pending={position.isPending}
                          error={position.error}
                          onLogin={onLogin}
                          onRetry={() => void position.refetch()}
                          missing="보유 잔고를 찾을 수 없어요."
                        />
                      ))}
                  </li>
                );
              })}
            </ul>
          )}
          {positions.data && !positions.isError && !held.length && (
            <p className="asset-empty">아직 보유한 투자계약증권이 없어요.</p>
          )}
          {positions.data && !positions.isError && (
            <ReadPages
              {...positions.data}
              setPage={(next) => {
                setSelected(null);
                setPage(next);
              }}
            />
          )}
        </div>
        <p className="asset-note">
          일반 주식은 화면 예시이며, 해외 종목은 1달러를 1,450원으로 계산했어요.
        </p>
      </section>
      {selling && <ReviewerLifecycleGuide step="holdings" />}
      {reviewingPayout && paid && (
        <ReviewerLifecycleGuide step="payoutBalance" />
      )}
    </main>
  );
}
