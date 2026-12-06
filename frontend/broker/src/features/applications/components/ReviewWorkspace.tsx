import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { Badge } from "@/shared/ui/Badge";
import { PageHeader } from "@/shared/ui/PageHeader";
import {
  canDecideReview,
  documentTypeLabels,
  getReview,
  listReviews,
  reviewDetailKey,
  reviewListKey,
  reviewStatusLabels,
  type ReviewStatus,
} from "../api";
import { ReviewActions } from "./ReviewActions";

const pageSize = 20;
const refreshInterval = 5000;
const panelClass =
  "space-y-4 rounded-2xl border border-line bg-white p-5 shadow-card";

function isReviewStatus(value: string): value is ReviewStatus {
  return Object.hasOwn(reviewStatusLabels, value);
}

export function ReviewWorkspace() {
  const [params, setParams] = useSearchParams();
  const id = params.get("id") ?? "";
  const rawStatus = params.get("status") ?? "";
  const status = isReviewStatus(rawStatus) ? rawStatus : undefined;
  const pageParam = Number(params.get("page"));
  const page =
    Number.isSafeInteger(pageParam) && pageParam > 1 ? pageParam - 1 : 0;

  const detail = useQuery({
    queryKey: reviewDetailKey(id),
    queryFn: ({ signal }) => getReview(id, signal),
    enabled: Boolean(id),
    refetchInterval: ({ state }) =>
      !state.error &&
      state.data?.status === "RECEIVED" &&
      !canDecideReview(state.data)
        ? refreshInterval
        : false,
  });
  const pendingReview =
    !detail.error &&
    detail.data?.status === "RECEIVED" &&
    !canDecideReview(detail.data);
  const reviews = useQuery({
    queryKey: [...reviewListKey, status, page],
    queryFn: ({ signal }) =>
      listReviews({ status, page, size: pageSize }, signal),
    refetchInterval: pendingReview ? refreshInterval : false,
  });

  function update(name: string, value: string) {
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (value) next.set(name, value);
      else next.delete(name);
      if (name === "status") next.delete("page");
      return next;
    });
  }

  const detailData = detail.data;
  const available = Boolean(
    detailData &&
    !detail.error &&
    !reviews.error &&
    canDecideReview(detailData),
  );

  return (
    <>
      <PageHeader
        title="사업 심사 관리"
        breadcrumbs={[{ label: "업무관리" }, { label: "사업 심사 관리" }]}
      />
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(420px,0.9fr)_minmax(0,1.7fr)]">
        <section className={panelClass}>
          <h2 className="flex items-baseline gap-3 font-bold">
            사업 심사 목록
            {reviews.data && (
              <span className="text-small font-normal text-muted">
                총 {reviews.data.totalCount}건
              </span>
            )}
          </h2>
          <label className="block">
            심사 상태
            <select
              className="ml-2 rounded border border-line p-1"
              value={status ?? ""}
              onChange={(event) => update("status", event.target.value)}
            >
              <option value="">전체</option>
              {Object.entries(reviewStatusLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          {reviews.isPending && (
            <p role="status">사업 심사를 불러오는 중입니다.</p>
          )}
          {reviews.error && <p role="alert">{reviews.error.message}</p>}
          {!reviews.error && reviews.data && (
            <>
              {!reviews.data.items.length && (
                <p>조회할 사업 심사가 없습니다.</p>
              )}
              <ul className="divide-y divide-line">
                {reviews.data.items.map((review) => (
                  <li key={review.reviewId}>
                    <button
                      type="button"
                      aria-pressed={id === review.reviewId}
                      className="flex w-full flex-wrap items-center justify-between gap-x-3 py-3 text-left text-brand aria-pressed:bg-brand-soft"
                      onClick={() => update("id", review.reviewId)}
                    >
                      <span className="break-all">{review.projectId}</span>
                      <Badge>{reviewStatusLabels[review.status]}</Badge>
                    </button>
                  </li>
                ))}
              </ul>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  disabled={page === 0}
                  onClick={() => update("page", String(page))}
                >
                  이전
                </button>
                <span>{page + 1} 페이지</span>
                <button
                  type="button"
                  disabled={(page + 1) * pageSize >= reviews.data.totalCount}
                  onClick={() => update("page", String(page + 2))}
                >
                  다음
                </button>
              </div>
            </>
          )}
        </section>
        <section className={panelClass}>
          <h2 className="font-bold">사업 심사 상세</h2>
          {!id && <p>목록에서 심사 건을 선택해 주세요.</p>}
          {id && detail.isPending && (
            <p role="status">상세 내용을 불러오는 중입니다.</p>
          )}
          {detail.error && <p role="alert">{detail.error.message}</p>}
          {detailData && !detail.error && (
            <>
              <dl className="grid grid-cols-[auto_1fr] items-center gap-2">
                <dt>심사 ID</dt>
                <dd className="break-all">{detailData.reviewId}</dd>
                <dt>사업 ID</dt>
                <dd className="break-all">{detailData.projectId}</dd>
                <dt>상태</dt>
                <dd>
                  <Badge>{reviewStatusLabels[detailData.status]}</Badge>
                </dd>
              </dl>
              <div>
                <h3 className="font-bold">증빙</h3>
                {detailData.documentRefs.length ? (
                  <ul className="list-inside list-disc">
                    {detailData.documentRefs.map((doc) => (
                      <li key={doc.documentId}>
                        {doc.documentType
                          ? documentTypeLabels[doc.documentType]
                          : "유형 미기록"}{" "}
                        · 버전 {doc.version}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p>등록된 증빙이 없습니다.</p>
                )}
              </div>
              {pendingReview && (
                <p role="status">처리 결과 반영을 기다리는 중입니다.</p>
              )}
              <ReviewActions
                key={detailData.reviewId}
                id={detailData.reviewId}
                available={available}
              />
            </>
          )}
        </section>
      </div>
    </>
  );
}
