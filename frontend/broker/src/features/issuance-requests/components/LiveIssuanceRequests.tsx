import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link } from "react-router-dom";
import { z } from "zod";
import {
  documentTypeLabels,
  getReview,
  reviewDetailKey,
} from "@/features/applications/api";
import {
  getApplication,
  workflowKey,
  type ApplicationDetail,
} from "@/features/contract-workflow/api";
import { useWorkflowMutation } from "@/features/contract-workflow/useWorkflowMutation";
import {
  formatTime,
  OfferingFields,
  panelClass,
} from "@/features/offering-documents/components";
import {
  pageSize,
  useOfferingSelection,
} from "@/features/offering-documents/hooks";
import { amountForUnits, formatUnits, formatWon } from "@/shared/lib/money";
import { Badge } from "@/shared/ui/Badge";
import { inputClass, primaryButtonClass } from "@/shared/ui/form";
import { PageHeader } from "@/shared/ui/PageHeader";
import {
  decideIssuanceRequest,
  listIssuanceRequests,
  type IssuanceDecision,
  type IssuanceRequestStatus,
} from "../api";

const statuses = [
  "SUBMITTED",
  "UNDER_REVIEW",
  "APPROVED",
  "REJECTED",
  "CANCELLED",
] as const;
const labels: Record<IssuanceRequestStatus, string> = {
  SUBMITTED: "접수",
  UNDER_REVIEW: "심사 중",
  APPROVED: "승인",
  REJECTED: "반려",
  CANCELLED: "취소",
};
const decisionForm = z
  .object({
    decision: z.enum(["APPROVED", "REJECTED"]),
    reason: z.string().trim().max(2000),
  })
  .refine(
    ({ decision, reason }) => decision === "APPROVED" || reason.length > 0,
  );

function IssuanceDecisionForm({ data }: { data: ApplicationDetail }) {
  const { applicationId, status } = data;
  const form = useForm<z.input<typeof decisionForm>>({
    defaultValues: { decision: "APPROVED", reason: "" },
  });
  const { mutation, retry, forbidden } = useWorkflowMutation(
    (key, _, body: IssuanceDecision) =>
      decideIssuanceRequest(applicationId, key, body),
  );
  const available = status === "SUBMITTED" || status === "UNDER_REVIEW";
  return (
    <div className="space-y-3">
      {mutation.error && <p role="alert">{mutation.error.message}</p>}
      {mutation.data && (
        <p role="status">발행 신청을 {labels[mutation.data.status]}했습니다.</p>
      )}
      {available && !forbidden && !mutation.data && (
        <form
          onSubmit={form.handleSubmit((values) => {
            if (retry) {
              mutation.mutate(retry);
              return;
            }
            const parsed = decisionForm.safeParse(values);
            if (!parsed.success) {
              form.setError("reason", {
                message:
                  "반려 사유를 입력해 주세요. 사유는 2,000자까지 입력할 수 있습니다.",
              });
              return;
            }
            mutation.mutate({
              decision: parsed.data.decision,
              reason: parsed.data.reason || undefined,
            });
          })}
        >
          <fieldset className="space-y-3" disabled={mutation.isPending}>
            <legend className="font-bold">발행 신청 결정</legend>
            {!retry && (
              <>
                <label className="block">
                  결정
                  <select className={inputClass} {...form.register("decision")}>
                    <option value="APPROVED">승인</option>
                    <option value="REJECTED">반려</option>
                  </select>
                </label>
                <label className="block">
                  사유
                  <textarea
                    className="block w-full rounded-xl border border-line p-3"
                    rows={3}
                    maxLength={2000}
                    {...form.register("reason")}
                  />
                </label>
                {form.formState.errors.reason && (
                  <p role="alert">{form.formState.errors.reason.message}</p>
                )}
              </>
            )}
            <button type="submit" className={primaryButtonClass}>
              {mutation.isPending
                ? "처리 중…"
                : retry
                  ? "같은 요청 다시 보내기"
                  : "결정 확정"}
            </button>
          </fieldset>
        </form>
      )}
    </div>
  );
}

function SubmittedDocuments({ reviewId }: { reviewId: string }) {
  const review = useQuery({
    queryKey: reviewDetailKey(reviewId),
    queryFn: ({ signal }) => getReview(reviewId, signal),
  });
  if (review.isPending)
    return <p role="status">사업 심사 증빙을 불러오는 중입니다.</p>;
  if (review.error) return <p role="alert">{review.error.message}</p>;
  if (!review.data.documentRefs.length)
    return <p>등록된 사업 심사 증빙이 없습니다.</p>;
  return (
    <ul className="list-inside list-disc">
      {review.data.documentRefs.map(({ documentId, documentType, version }) => (
        <li key={documentId}>
          {documentType ? documentTypeLabels[documentType] : "유형 미기록"} ·
          버전 {version}
        </li>
      ))}
    </ul>
  );
}

function IssuanceDetail({ data }: { data: ApplicationDetail }) {
  const [tab, setTab] = useState<"request" | "documents">("request");
  const project = useQuery({
    queryKey: [...workflowKey, "project", data.applicationId],
    queryFn: ({ signal }) => getApplication(data.applicationId, true, signal),
    select: (result) => result.project,
  });
  const state =
    data.status === "APPROVED"
      ? data.offeringId
        ? "조건 확정"
        : "조건 검토 중"
      : labels[data.status];
  return (
    <>
      <div className="space-y-2">
        <h3 className="break-all text-title font-bold">
          {project.data?.name ?? data.projectId}
        </h3>
        <Badge>{state}</Badge>
        {project.data?.companyName && <p>{project.data.companyName}</p>}
      </div>
      <div className="flex flex-wrap gap-4 border-b border-line">
        <button
          type="button"
          aria-pressed={tab === "request"}
          onClick={() => setTab("request")}
          className="py-2 aria-pressed:border-b-2 aria-pressed:border-brand aria-pressed:text-brand"
        >
          발행 신청 정보
        </button>
        <button
          type="button"
          aria-pressed={tab === "documents"}
          onClick={() => setTab("documents")}
          className="py-2 aria-pressed:border-b-2 aria-pressed:border-brand aria-pressed:text-brand"
        >
          사업 심사 제출 서류
        </button>
      </div>
      {tab === "request" ? (
        <>
          <OfferingFields
            rows={[
              ["발행 신청 ID", data.applicationId],
              ["사업 ID", data.projectId],
              ["제출 시각", formatTime(data.requestedAt)],
              ["희망 발행 좌수", formatUnits(data.desiredQuantity)],
              ["희망 1좌 금액", formatWon(data.desiredUnitPrice)],
              [
                "희망 모집금액",
                formatWon(
                  amountForUnits(data.desiredQuantity, data.desiredUnitPrice),
                ),
              ],
              ["공모 희망 시작", formatTime(data.desiredOpensAt)],
              ["공모 희망 종료", formatTime(data.desiredClosesAt)],
              [
                "희망 최소 성립 비율",
                data.desiredMinSuccessRateBps === null
                  ? null
                  : `${data.desiredMinSuccessRateBps / 100}%`,
              ],
              ["신청 사유", data.applicationReason],
              ["결정 시각", formatTime(data.decidedAt)],
              ["결정 사유", data.decisionReason],
            ]}
          />
          {project.error && (
            <p role="alert">
              Issuer 사업 정보 조회 실패 · {project.error.message}
            </p>
          )}
          {project.data && (
            <OfferingFields
              rows={[
                ["사업 요약", project.data.summary],
                ["자금 사용 목적", project.data.fundingPurpose],
                ["총사업비", formatWon(project.data.businessCost)],
              ]}
            />
          )}
        </>
      ) : (
        <SubmittedDocuments reviewId={data.reviewId} />
      )}
      <IssuanceDecisionForm data={data} />
      {data.status === "APPROVED" && (
        <Link
          className="text-brand underline"
          to={`/contracts?id=${encodeURIComponent(data.applicationId)}`}
        >
          투자계약 관리로 이동
        </Link>
      )}
    </>
  );
}

export function LiveIssuanceRequests() {
  const selection = useOfferingSelection(statuses);
  const { id, status, page, update } = selection;
  const list = useQuery({
    queryKey: [...workflowKey, "issuance-list", status, page],
    queryFn: ({ signal }) =>
      listIssuanceRequests({ status, page, size: pageSize }, signal),
  });
  const selectedId = id || list.data?.items[0]?.applicationId || "";
  const detail = useQuery({
    queryKey: [...workflowKey, "application", selectedId],
    queryFn: ({ signal }) => getApplication(selectedId, false, signal),
    enabled: Boolean(selectedId),
  });
  return (
    <>
      <PageHeader
        title="발행 신청 관리"
        breadcrumbs={[{ label: "업무관리" }, { label: "발행 신청 관리" }]}
      />
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(380px,0.85fr)_minmax(0,2fr)]">
        <section className={panelClass}>
          <h2 className="flex items-baseline gap-3 font-bold">
            발행 신청 목록
            {list.data && (
              <span className="text-small font-normal text-muted">
                총 {list.data.totalCount}건
              </span>
            )}
          </h2>
          <label className="block">
            신청 상태
            <select
              className="ml-2 rounded border border-line p-1"
              value={status ?? ""}
              onChange={(event) => {
                update("status", event.target.value);
              }}
            >
              <option value="">전체</option>
              {statuses.map((status) => (
                <option key={status} value={status}>
                  {labels[status]}
                </option>
              ))}
            </select>
          </label>
          {list.isPending && (
            <p role="status">발행 신청을 불러오는 중입니다.</p>
          )}
          {list.error && <p role="alert">{list.error.message}</p>}
          {list.data && !list.error && (
            <>
              {!list.data.items.length && <p>조건에 맞는 신청이 없습니다.</p>}
              <ul className="divide-y divide-line">
                {list.data.items.map((item) => (
                  <li key={item.applicationId}>
                    <button
                      type="button"
                      aria-pressed={item.applicationId === selectedId}
                      onClick={() => update("id", item.applicationId)}
                      className="flex w-full flex-wrap justify-between gap-2 py-3 text-left text-brand aria-pressed:bg-brand-soft"
                    >
                      <span className="break-all">{item.projectId}</span>
                      <Badge>{labels[item.status]}</Badge>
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
                  disabled={(page + 1) * pageSize >= list.data.totalCount}
                  onClick={() => update("page", String(page + 2))}
                >
                  다음
                </button>
              </div>
            </>
          )}
        </section>
        <section className={panelClass}>
          <h2 className="font-bold">발행 신청 상세</h2>
          {!selectedId && <p>목록에서 신청을 선택해 주세요.</p>}
          {selectedId && detail.isPending && (
            <p role="status">신청 상세를 불러오는 중입니다.</p>
          )}
          {detail.error && <p role="alert">{detail.error.message}</p>}
          {detail.data && !detail.error && (
            <IssuanceDetail key={selectedId} data={detail.data} />
          )}
        </section>
      </div>
    </>
  );
}
