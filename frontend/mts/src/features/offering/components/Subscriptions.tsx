import { useState } from "react";
import { Icon } from "@/shared/components/Icon";
import { formatInteger, formatWon as won } from "@/shared/lib/money";
import { useTokenList } from "@/features/trading/hooks/useTokenList";
import { useOfferingDemo } from "../hooks/offeringContext";
import { applicationAmounts, offeringStamp as stamp } from "../mocks/offerings";
import PublicOfferingList from "./PublicOfferingList";
import GrowthStories from "./GrowthStories";
import "./subscriptions.css";

export default function Subscriptions() {
  const { navigate } = useTokenList();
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

      {tab === "open" && <PublicOfferingList />}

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
