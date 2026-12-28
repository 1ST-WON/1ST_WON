import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { presentationOfferings } from "@/shared/api/presentationOfferings";
import { useOfferingDemo } from "../hooks/offeringContext";
import { showcaseOffering } from "../mocks/showcase";
import { wattOn } from "@/shared/api/wattOn";
import { useTokenList } from "@/features/trading/hooks/useTokenList";
import { useMtsRead } from "@/shared/api/useMtsRead";
import { GuideFocus } from "@/shared/GuideFocus";
import { ReviewerTradeStart } from "@/shared/ReviewerLifecycleGuide";
import { Icon } from "@/shared/components/Icon";
import "@/shared/guide-focus.css";
import {
  ReadPages,
  ReadState,
  useReadPage,
} from "@/shared/components/ReadState";
import { formatInteger, formatWon } from "@/shared/lib/money";
import {
  getSubscription,
  listSubscriptions,
  subscriptionPaymentStatus,
  subscriptionStatus,
} from "../api/subscriptions";
import type { SubscriptionRecord } from "../api/subscriptions";
import "@/features/account/components/assets.css";
import "@/features/trading/components/orders.css";

const settlementRefreshMs = 5_000;

export type SubscriptionHistoryState = {
  receipt: {
    subscriptionId: string;
    offeringId: string;
    title: string;
    guided: boolean;
  };
};

const receiptGuide = [
  {
    selector: "[data-subscription-receipt]",
    placement: "left" as const,
    heading: "방금 신청한 청약이에요",
    tip: "신청 좌수와 납입 상태를 확인해요. 카드에서 상세를 보거나 아래 버튼으로 매수·매도 체험을 이어가세요.",
  },
];

function SubscriptionValues({ entry }: { entry: SubscriptionRecord }) {
  return (
    <dl className="asset-sum">
      {entry.offeringTitle && (
        <div>
          <dt>상품명</dt>
          <dd>{entry.offeringTitle}</dd>
        </div>
      )}
      <div>
        <dt>청약 번호</dt>
        <dd>{entry.subscriptionId}</dd>
      </div>
      <div>
        <dt>청약 상태</dt>
        <dd>{subscriptionStatus(entry.status)}</dd>
      </div>
      <div>
        <dt>신청 좌수</dt>
        <dd>{formatInteger(BigInt(entry.quantity))}좌</dd>
      </div>
      <div>
        <dt>배정 좌수</dt>
        <dd>
          {entry.allocatedQuantity === null
            ? "미확정"
            : `${formatInteger(BigInt(entry.allocatedQuantity))}좌`}
        </dd>
      </div>
      <div>
        <dt>납입 상태</dt>
        <dd>{subscriptionPaymentStatus(entry.paymentStatus)}</dd>
      </div>
      <div>
        <dt>환불 금액</dt>
        <dd>
          {entry.refundAmount === null
            ? "미확정"
            : formatWon(BigInt(entry.refundAmount))}
        </dd>
      </div>
    </dl>
  );
}

export function MySubscriptionList({
  onViewOfferings,
}: {
  onViewOfferings: () => void;
}) {
  const { navigate } = useTokenList();
  const router = useNavigate();
  const { state, key } = useLocation();
  const receipt = (state as SubscriptionHistoryState | null)?.receipt;
  const { page, setPage } = useReadPage("historyPage");
  const [params] = useSearchParams();
  const offeringId =
    params.get("offering") === "watton" ? wattOn.offeringId : undefined;
  const { items: catalog } = useOfferingDemo();
  const query = useMtsRead(
    ["subscriptions", offeringId ?? "all", page],
    (token, signal) => listSubscriptions(token, page, signal, offeringId),
    true,
    settlementRefreshMs,
  );

  if (!query.data) {
    return (
      <ReadState
        pending={query.isPending}
        error={query.error}
        onLogin={() => navigate("auth")}
        onRetry={() => void query.refetch()}
        missing="내 청약 내역을 찾을 수 없어요."
      />
    );
  }
  return (
    <>
      {receipt?.guided && <div className="demo-guide-inline" />}
      {query.data.items.length ? (
        <ul className="sub-grid">
          {query.data.items.map((entry) => {
            const recentReceipt =
              entry.subscriptionId === receipt?.subscriptionId
                ? receipt
                : undefined;
            const productId =
              entry.offeringId ?? recentReceipt?.offeringId ?? offeringId;
            const showcase = productId
              ? showcaseOffering(productId)
              : undefined;
            const mockId =
              productId === wattOn.offeringId
                ? wattOn.mockId
                : presentationOfferings.find(
                    (row) => row.offeringId === productId,
                  )?.mockId;
            const product = catalog.find((row) => row.id === mockId);
            const image = showcase
              ? `images/${showcase.image}`
              : (product?.detail.image ?? "images/subscription-apply.png");
            const category = showcase?.category ?? product?.category;
            const issuer = showcase?.company ?? product?.issuer;
            return (
              <li key={entry.subscriptionId} className="pcard status-접수">
                <button
                  className="pcard-main"
                  data-subscription-receipt={recentReceipt ? "" : undefined}
                  onClick={() =>
                    void router(
                      `/subscriptions/history/${entry.subscriptionId}`,
                      {
                        state: {
                          fromMySubscriptions: true,
                          guided: recentReceipt?.guided,
                        },
                      },
                    )
                  }
                >
                  <span className="pcard-photo">
                    <img src={`${import.meta.env.BASE_URL}${image}`} alt="" />
                    <span className="pcard-chip">
                      {subscriptionStatus(entry.status)}
                    </span>
                  </span>
                  {category && <small>{category}</small>}
                  <strong>
                    {entry.offeringTitle ??
                      recentReceipt?.title ??
                      product?.name ??
                      "청약 내역"}
                  </strong>
                  {issuer && (
                    <span className="pcard-issuer">
                      {issuer} <Icon name="chevron" size={13} />
                    </span>
                  )}
                  <span className="pcard-rate">
                    <span className="pcard-rate-head">
                      <small>신청 좌수</small>
                      <b>{formatInteger(BigInt(entry.quantity))}좌</b>
                    </span>
                    {entry.allocatedQuantity !== null && (
                      <small>
                        배정 {formatInteger(BigInt(entry.allocatedQuantity))}좌
                      </small>
                    )}
                    <small>
                      납입 · {subscriptionPaymentStatus(entry.paymentStatus)}
                    </small>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="sub-empty">
          <p>아직 청약한 내역이 없어요.</p>
          <button className="sub-apply" onClick={onViewOfferings}>
            청약 상품 보기
          </button>
        </div>
      )}
      <ReadPages
        page={query.data.page}
        size={query.data.size}
        totalCount={query.data.totalCount}
        setPage={setPage}
      />
      {receipt?.guided && (
        <>
          {query.data.items.some(
            (entry) => entry.subscriptionId === receipt.subscriptionId,
          ) && <ReviewerTradeStart />}
          <GuideFocus
            key={key}
            title="2단계 · MTS 청약"
            targets={receiptGuide}
          />
        </>
      )}
    </>
  );
}

export function MySubscriptionDetail({
  id,
  back,
  guided = false,
}: {
  id: string;
  back: () => void;
  guided?: boolean;
}) {
  const { navigate } = useTokenList();
  const query = useMtsRead(
    ["subscription", id],
    (token, signal) => getSubscription(token, id, signal),
    true,
    settlementRefreshMs,
  );
  return (
    <main
      className="asset-page order-page subscription-history-page"
      aria-label="내 청약 상세"
    >
      <div className="asset-head order-head">
        <h1>내 청약 상세</h1>
        <button className="asset-link" onClick={back}>
          내 청약 내역
        </button>
      </div>
      {query.data && !query.isError ? (
        <section aria-label="청약 결과">
          <SubscriptionValues entry={query.data} />
          {guided && <ReviewerTradeStart />}
          {query.data.status === "COMPLETED" && (
            <button className="small-action" onClick={() => navigate("assets")}>
              보유 종목 보기
            </button>
          )}
        </section>
      ) : (
        <ReadState
          pending={query.isPending}
          error={query.error}
          onLogin={() => navigate("auth")}
          onRetry={() => void query.refetch()}
          missing="청약 내역을 찾을 수 없어요."
        />
      )}
    </main>
  );
}
