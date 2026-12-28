import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { Badge } from "@/shared/ui/Badge";
import { formatWon } from "@/shared/lib/money";
import {
  WorkspaceStatusTabs,
  WorkspaceTable,
  WorkspaceTabs,
} from "@/shared/ui/WorkspacePanels";
import {
  formatTime,
  OfferingFields,
} from "@/features/offering-documents/components";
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
import { ReviewPdf } from "./ReviewPdf";
import { ReviewRiskDiagnosis } from "./ReviewRiskDiagnosis";

const pageSize = 20;
const refreshInterval = 5000;
const panelClass =
  "space-y-4 rounded-2xl border border-line bg-white p-5 shadow-card";

const reviewActions: Record<string, string> = {
  SUBMIT: "심사 접수",
  APPROVE: "승인 결정 접수",
  REJECT: "반려 결정 접수",
  REQUEST_SUPPLEMENT: "보완 요청 접수",
};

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
    queryFn: ({ signal }) => getReview(id, signal, true),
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
      listReviews(
        { status, page, size: pageSize, includeProject: true },
        signal,
      ),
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
  const project = detailData?.project;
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
      <WorkspaceStatusTabs
        labels={reviewStatusLabels}
        value={status ?? ""}
        onChange={(value) => update("status", value)}
      />
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(420px,0.9fr)_minmax(0,1.7fr)]">
        <section className={panelClass} data-reviewer-review-list>
          <h2 className="flex items-baseline gap-3 font-bold">
            사업 심사 목록
            {reviews.data && (
              <span className="text-small font-normal text-muted">
                총 {reviews.data.totalCount}건
              </span>
            )}
          </h2>
          {reviews.isPending && (
            <p role="status">사업 심사를 불러오는 중입니다.</p>
          )}
          {reviews.error && <p role="alert">{reviews.error.message}</p>}
          {!reviews.error && reviews.data && (
            <>
              <WorkspaceTable
                columns={["신청번호", "사업명", "기업명", "접수일", "상태"]}
                className="min-w-[640px]"
                selectedId={id}
                rows={reviews.data.items.map((review) => ({
                  id: review.reviewId,
                  cells: [
                    review.reviewId,
                    reviews.data?.projectNames?.[review.projectId]
                      ?.projectName ?? "",
                    reviews.data?.projectNames?.[review.projectId]
                      ?.companyName ?? "",
                    formatTime(review.receivedAt) ?? "",
                    <Badge>{reviewStatusLabels[review.status]}</Badge>,
                  ],
                }))}
                onSelect={(id) => update("id", id)}
              />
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
              <div className="flex flex-wrap items-center gap-2">
                {project && <p className="font-semibold">{project.name}</p>}
                <Badge>{reviewStatusLabels[detailData.status]}</Badge>
              </div>
              <ReviewRiskDiagnosis
                key={`risk-${detailData.reviewId}`}
                id={detailData.reviewId}
              />
              <WorkspaceTabs
                key={`tabs-${detailData.reviewId}`}
                tabs={[
                  {
                    label: "사업 정보",
                    content: (
                      <OfferingFields
                        rows={[
                          ["심사 ID", detailData.reviewId],
                          ["사업 ID", detailData.projectId],
                          ["사업명", project?.name],
                          ["사업 요약", project?.summary],
                          ["자금 사용 계획", project?.fundingPurpose],
                          [
                            "총사업비",
                            project ? formatWon(project.businessCost) : null,
                          ],
                          ["접수 시각", formatTime(detailData.receivedAt)],
                          ["상태", reviewStatusLabels[detailData.status]],
                        ]}
                      />
                    ),
                  },
                  {
                    label: `제출 서류 (${detailData.documentRefs.length})`,
                    content: detailData.documentRefs.length ? (
                      <ul className="list-inside list-disc">
                        {detailData.documentRefs.map((doc) => (
                          <li key={doc.documentId}>
                            {doc.documentType
                              ? documentTypeLabels[doc.documentType]
                              : "유형 미기록"}{" "}
                            · 버전 {doc.version}
                            {doc.objectRef.endsWith(".pdf") && (
                              <ReviewPdf
                                reviewId={detailData.reviewId}
                                documentId={doc.documentId}
                              />
                            )}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p>등록된 증빙이 없습니다.</p>
                    ),
                  },
                  {
                    label: "심사 검토",
                    content: (
                      <p>
                        {available
                          ? "이 심사 건의 결정을 접수할 수 있습니다."
                          : "현재 처리 가능한 심사 결정이 없습니다."}
                      </p>
                    ),
                  },
                  {
                    label: "심사 이력",
                    content: detailData.history?.length ? (
                      <ul className="space-y-2">
                        {detailData.history.map(
                          ({ action, reason, at }, index) => (
                            <li key={`${at}:${index}`}>
                              {reviewActions[action] ?? action} ·{" "}
                              {formatTime(at)}
                              {reason && <p>{reason}</p>}
                            </li>
                          ),
                        )}
                      </ul>
                    ) : (
                      <p>조회할 심사 이력이 없습니다.</p>
                    ),
                  },
                ]}
              />
              {pendingReview && (
                <p role="status">처리 결과 반영을 기다리는 중입니다.</p>
              )}
              <ReviewActions
                key={`actions-${detailData.reviewId}`}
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
