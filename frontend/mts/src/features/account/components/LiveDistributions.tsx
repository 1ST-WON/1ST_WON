import { useNavigate, useSearchParams } from "react-router-dom";
import { apiError, bearer, mtsApi } from "@/shared/api/client";
import { listPageSize, useMtsRead } from "@/shared/api/useMtsRead";
import {
  ReadPages,
  ReadState,
  useReadPage,
} from "@/shared/components/ReadState";
import { formatInteger, formatWon } from "@/shared/lib/money";
import { useTokenList } from "@/features/trading/hooks/useTokenList";
import { presentationSecurity } from "@/shared/api/presentationOfferings";
import { showcaseSecurity } from "@/features/offering/mocks/showcase";
import {
  ReviewerLifecycleGuide,
  ReviewerTourComplete,
  reviewerPayout,
} from "@/shared/ReviewerLifecycleGuide";
import { GuideFinish } from "@/shared/MtsDemoGuide";
import { getDistribution } from "../api/distributions";

const payment = {
  PENDING: "지급 대기",
  PAID: "지급 완료",
  ZERO_AMOUNT: "지급 대상 없음",
  FAILED: "지급 실패",
};
const date = new Intl.DateTimeFormat("ko-KR", {
  dateStyle: "medium",
  timeZone: "Asia/Seoul",
});
const dateTime = new Intl.DateTimeFormat("ko-KR", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Seoul",
});

export default function LiveDistributions({
  securityId,
}: {
  securityId: string;
}) {
  const { navigate } = useTokenList();
  const router = useNavigate();
  const productName =
    showcaseSecurity(securityId)?.title ??
    presentationSecurity(securityId)?.name ??
    "투자계약증권 분배금";
  const [params, setParams] = useSearchParams();
  const reviewing = params.get("guide") === reviewerPayout;
  const selected = params.get("distribution");
  const { page, setPage } = useReadPage();
  const list = useMtsRead(
    ["distributions", securityId, page],
    async (token, signal) => {
      const { data, error, response } = await mtsApi.GET(
        "/api/v1/distributions",
        {
          headers: bearer(token),
          params: { query: { securityId, page, size: listPageSize } },
          signal,
        },
      );
      if (!data) throw apiError(response, error);
      return data;
    },
    !selected,
  );
  const detail = useMtsRead(
    ["distribution", securityId, selected ?? ""],
    (token, signal) =>
      getDistribution(token, securityId, selected ?? "", signal),
    Boolean(selected),
  );
  const query = selected ? detail : list;
  const items = list.data?.items ?? [];

  function select(id?: string) {
    const next = new URLSearchParams(params);
    if (id) next.set("distribution", id);
    else next.delete("distribution");
    setParams(next);
  }

  return (
    <main className="asset-page order-page" aria-label="분배 내역">
      <div className="asset-head order-head">
        <h1>{selected ? "분배 상세" : "분배 내역"}</h1>
        <button
          className="asset-link"
          onClick={() => (selected ? select() : navigate("assets"))}
        >
          {selected ? "분배 내역" : "국내잔고"}
        </button>
      </div>
      {!query.data || query.isError ? (
        <ReadState
          pending={query.isPending}
          error={query.error}
          onLogin={() => void router("/auth", { state: { fromMts: true } })}
          onRetry={() => void query.refetch()}
          missing="분배 내역을 찾을 수 없어요."
        />
      ) : selected && detail.data ? (
        <section aria-label="분배 회차 정보">
          <h2 className="asset-head">{productName}</h2>
          {reviewing && <div className="demo-guide-inline" />}
          <dl className="asset-sum">
            <div>
              <dt>지급 상태</dt>
              <dd>{payment[detail.data.paymentStatus]}</dd>
            </div>
            <div data-reviewer-payout-detail={reviewing ? "" : undefined}>
              <dt>
                {detail.data.paymentStatus === "PAID"
                  ? "지급액"
                  : "지급 예정액"}
              </dt>
              <dd>{formatWon(BigInt(detail.data.payableAmount))}</dd>
            </div>
            <div>
              <dt>기준일 보유 수량</dt>
              <dd>{formatInteger(BigInt(detail.data.eligibleQuantity))}토큰</dd>
            </div>
            <div>
              <dt>기준 시각 (한국시간)</dt>
              <dd>{dateTime.format(new Date(detail.data.recordAt))}</dd>
            </div>
            <div>
              <dt>분배 회차 번호</dt>
              <dd>{detail.data.roundId}</dd>
            </div>
          </dl>
          {detail.data.paymentStatus === "PAID" && <GuideFinish />}
          {reviewing && detail.data.paymentStatus === "PAID" && (
            <>
              <ReviewerTourComplete />
              <ReviewerLifecycleGuide step="payoutDetail" />
            </>
          )}
        </section>
      ) : items.length ? (
        <ul className="order-list">
          {items.map((row) => (
            <li key={row.roundId}>
              <button
                className="asset-row order-row"
                onClick={() => select(row.roundId)}
              >
                <span className="order-main">
                  <strong>{productName}</strong>
                  <small>
                    기준일 {date.format(new Date(row.recordAt))} · 보유{" "}
                    {formatInteger(BigInt(row.eligibleQuantity))}토큰
                  </small>
                </span>
                <span className="order-state">
                  <b>{formatWon(BigInt(row.payableAmount))}</b>
                  <small>{payment[row.paymentStatus]}</small>
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="asset-empty">아직 분배 내역이 없어요.</p>
      )}
      {!selected && list.data && <ReadPages {...list.data} setPage={setPage} />}
    </main>
  );
}
