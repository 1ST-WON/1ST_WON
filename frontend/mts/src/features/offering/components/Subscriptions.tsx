import { useState } from "react";
import { Icon } from "@/shared/components/Icon";
import {
  amountForUnits,
  formatCompactWon,
  formatInteger,
  formatWon as won,
  percentage,
} from "@/shared/lib/money";
import { useTokenList } from "@/features/trading/hooks/useTokenList";
import { useOfferingDemo } from "../hooks/offeringContext";
import {
  applicationAmounts,
  offeringLabel,
  offeringStamp as stamp,
} from "../mocks/offerings";
import type { Offering } from "../mocks/offerings";
import GrowthStories from "./GrowthStories";
import "./subscriptions.css";

const badge = (item: Offering) =>
  item.daysLeft <= 1 ? "오늘 마감" : `D-${item.daysLeft - 1}`;
const chip = (item: Offering) =>
  item.status === "진행중"
    ? `청약 중 · ${badge(item)}`
    : offeringLabel(item.status);
const rate = (item: Offering) =>
  percentage(item.subscribedUnits, item.totalUnits);
const amount = (value: bigint) => formatCompactWon(value, 3);

export default function Subscriptions() {
  const { navigate, favorites, toggleFavorite } = useTokenList();
  const {
    items,
    applications: mine,
    settle: closeMine,
    reset: resetMine,
  } = useOfferingDemo();
  const [tab, setTab] = useState<"open" | "mine">("open");

  return (
    <main className="products-page sub-page">
      <div className="issue-heading">
        <h1>청약</h1>
        <button className="small-action" onClick={() => navigate("tokens")}>
          투자계약증권 시세
        </button>
      </div>
      <div className="sub-tabs" role="tablist" aria-label="청약 메뉴">
        <button
          role="tab"
          aria-selected={tab === "open"}
          onClick={() => setTab("open")}
        >
          청약 신청
        </button>
        <button
          role="tab"
          aria-selected={tab === "mine"}
          onClick={() => setTab("mine")}
        >
          내 청약 내역{mine?.length ? ` ${mine.length}` : ""}
        </button>
      </div>

      {tab === "open" && (
        <>
          <ul className="sub-grid">
            {items.map((item) => (
              <li key={item.id} className={"pcard status-" + item.status}>
                <button
                  className="pcard-heart"
                  aria-label={`${item.issuer} 관심기업 ${favorites.includes(item.id) ? "해제" : "추가"}`}
                  aria-pressed={favorites.includes(item.id)}
                  onClick={() => toggleFavorite(item.id)}
                >
                  <Icon name="heart" size={20} />
                </button>
                <button
                  className="pcard-main"
                  onClick={() => navigate("subscriptions/" + item.id)}
                >
                  <span className="pcard-photo">
                    <img
                      src={`${import.meta.env.BASE_URL}${item.detail.image}`}
                      alt=""
                    />
                    <span className="pcard-chip">{chip(item)}</span>
                  </span>
                  <small>{item.category}</small>
                  <strong>{item.detail.headline.replace(/\n/g, " ")}</strong>
                  <span className="pcard-issuer">
                    {item.issuer} <Icon name="chevron" size={13} />
                  </span>
                  <span className="pcard-rate">
                    <span className="pcard-rate-head">
                      <small>달성률</small>
                      <b>{String(rate(item))}%</b>
                    </span>
                    <span
                      className="sub-bar"
                      role="img"
                      aria-label={`모집 달성률 ${String(rate(item))}%`}
                    >
                      <i style={{ width: String(rate(item)) + "%" }} />
                    </span>
                    <small>
                      {amount(
                        amountForUnits(item.subscribedUnits, item.unitPrice),
                      )}{" "}
                      / {amount(item.totalAmount)}
                    </small>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      {tab === "mine" &&
        (!mine.length ? (
          <div className="sub-empty">
            <p>아직 청약한 내역이 없어요.</p>
            <button className="sub-apply" onClick={() => setTab("open")}>
              청약 상품 보기
            </button>
          </div>
        ) : (
          <>
            <ul className="sub-grid">
              {mine.map((row) => {
                const info = items.find((item) => item.id === row.productId);
                if (!info) return null;
                const unit = info.unitLabel;
                const { quantity, total, allocated, paid, refund } =
                  applicationAmounts(info, row);
                return (
                  <li key={row.productId} className="pcard status-접수">
                    <button
                      className="pcard-main"
                      onClick={() => navigate("subscriptions/" + row.productId)}
                    >
                      <span className="pcard-photo">
                        {info && (
                          <img
                            src={`${import.meta.env.BASE_URL}${info.detail.image}`}
                            alt=""
                          />
                        )}
                        <span className="pcard-chip">
                          {row.settled
                            ? allocated > BigInt(0)
                              ? "청약 완료"
                              : "미배정"
                            : "청약 접수"}
                        </span>
                      </span>
                      <small>{info?.category || "투자계약증권"}</small>
                      <strong>
                        {info.detail.headline.replace(/\n/g, " ")}
                      </strong>
                      <span className="pcard-issuer">
                        {info.issuer} <Icon name="chevron" size={13} />
                      </span>
                      <span className="pcard-rate">
                        <span className="pcard-rate-head">
                          <small>청약금</small>
                          <b>{won(total)}</b>
                        </span>
                        <small>
                          {formatInteger(quantity)}
                          {unit} · 1{unit} {won(info.unitPrice)}
                        </small>
                        {row.settled ? (
                          <>
                            <small>
                              배정 {formatInteger(allocated)}
                              {unit} · 납입 {won(paid)}
                            </small>
                            <small>
                              {allocated === BigInt(0)
                                ? "전액 환불"
                                : refund > BigInt(0)
                                  ? "납입 완료 · 일부 환불"
                                  : "납입 완료"}
                              {refund > BigInt(0)
                                ? ` · 환불 ${won(refund)}`
                                : ""}
                            </small>
                          </>
                        ) : (
                          <small>증거금 예약 중</small>
                        )}
                        <small>{stamp(row.at)} 접수</small>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <div className="sub-demo-actions">
              <button className="sub-reset" onClick={closeMine}>
                청약 마감 처리 (데모)
              </button>
              <button className="sub-reset" onClick={resetMine}>
                청약 내역 초기화 (데모)
              </button>
            </div>
          </>
        ))}

      <GrowthStories />
    </main>
  );
}
