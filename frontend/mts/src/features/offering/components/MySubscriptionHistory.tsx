import { useNavigate, useSearchParams } from "react-router-dom";
import {
  presentationEnabled,
  presentationOfferings,
} from "@/shared/api/presentationOfferings";
import { useOfferingDemo } from "../hooks/offeringContext";
import { listPageSize } from "@/shared/api/useMtsRead";
import { wattOn } from "@/shared/api/wattOn";
import { useTokenList } from "@/features/trading/hooks/useTokenList";
import { useMtsRead } from "@/shared/api/useMtsRead";
import { Icon } from "@/shared/components/Icon";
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

const settlementRefreshMs = 5_000;

function SubscriptionValues({ entry }: { entry: SubscriptionRecord }) {
  return (
    <dl>
      <dt>신청 좌수</dt>
      <dd>{formatInteger(BigInt(entry.quantity))}좌</dd>
      <dt>배정 좌수</dt>
      <dd>
        {entry.allocatedQuantity === null
          ? "미확정"
          : `${formatInteger(BigInt(entry.allocatedQuantity))}좌`}
      </dd>
      <dt>납입 상태</dt>
      <dd>{subscriptionPaymentStatus(entry.paymentStatus)}</dd>
      <dt>환불 금액</dt>
      <dd>
        {entry.refundAmount === null
          ? "미확정"
          : formatWon(BigInt(entry.refundAmount))}
      </dd>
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
  const { page, setPage } = useReadPage("historyPage");
  const [params] = useSearchParams();
  const showWattOn = params.get("offering") === "watton";
  const offeringId = showWattOn ? wattOn.offeringId : undefined;
  const { items: catalog } = useOfferingDemo();
  const generic = useMtsRead(
    ["subscriptions", offeringId ?? "all", page],
    (token, signal) => listSubscriptions(token, page, signal, offeringId),
    !presentationEnabled,
    settlementRefreshMs,
  );
  const showcase = useMtsRead(
    ["subscriptions", "showcase", page],
    async (token, signal) => {
      const results = await Promise.all(
        presentationOfferings.map((product) =>
          listSubscriptions(token, page, signal, product.offeringId),
        ),
      );
      return {
        page,
        size: listPageSize,
        totalCount: Math.max(...results.map((result) => result.totalCount)),
        items: results.flatMap((result, index) =>
          result.items.map((entry) => ({
            entry,
            mockId: presentationOfferings[index].mockId,
          })),
        ),
      };
    },
    presentationEnabled,
    settlementRefreshMs,
  );
  const query = presentationEnabled ? showcase : generic;
  const rows = presentationEnabled
    ? (showcase.data?.items ?? [])
    : (generic.data?.items.map((entry) => ({
        entry,
        mockId: showWattOn ? wattOn.mockId : undefined,
      })) ?? []);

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
      {rows.length ? (
        <ul className="sub-grid">
          {rows.map(({ entry, mockId }) => {
            const product = catalog.find((row) => row.id === mockId);
            return (
              <li key={entry.subscriptionId} className="pcard status-접수">
                <button
                  className="pcard-main"
                  onClick={() =>
                    void router(
                      `/subscriptions/history/${entry.subscriptionId}`,
                      { state: { fromMySubscriptions: true } },
                    )
                  }
                >
                  <span className="pcard-photo">
                    <img
                      src={`${import.meta.env.BASE_URL}${product?.detail.image ?? "images/subscription-apply.png"}`}
                      alt=""
                    />
                    <span className="pcard-chip">
                      {subscriptionStatus(entry.status)}
                    </span>
                  </span>
                  {product && <small>{product.category}</small>}
                  <strong>{product?.name ?? "청약 내역"}</strong>
                  {product ? (
                    <span className="pcard-issuer">
                      {product.issuer} <Icon name="chevron" size={13} />
                    </span>
                  ) : (
                    <small>{entry.subscriptionId}</small>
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
    </>
  );
}

export function MySubscriptionDetail({
  id,
  back,
}: {
  id: string;
  back: () => void;
}) {
  const { navigate } = useTokenList();
  const query = useMtsRead(
    ["subscription", id],
    (token, signal) => getSubscription(token, id, signal),
    true,
    settlementRefreshMs,
  );
  return (
    <main className="products-page sub-page">
      <div className="tall-bar">
        <button aria-label="내 청약 목록으로" onClick={back}>
          <Icon name="back" size={24} />
        </button>
      </div>
      <div className="issue-heading">
        <h1>내 청약 상세</h1>
      </div>
      {query.data ? (
        <section className="biz-section" aria-label="청약 결과">
          <h2 className="biz-heading">
            {subscriptionStatus(query.data.status)}
          </h2>
          <p>청약 번호 {query.data.subscriptionId}</p>
          <SubscriptionValues entry={query.data} />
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
