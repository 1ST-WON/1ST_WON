import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  reviewerTourQuery,
  useReviewerTour,
} from "@/features/portal/guide/reviewerTourState";
import { BrokerDemoGuide } from "@/shared/BrokerDemoGuide";
import { formatUnits, formatWon } from "@/shared/lib/money";
import { mtsHref } from "@/shared/lib/mts-href";
import { Badge } from "@/shared/ui/Badge";
import {
  WorkspaceDialog,
  WorkspaceStatusTabs,
  WorkspaceTabs,
} from "@/shared/ui/WorkspacePanels";
import { PageHeader } from "@/shared/ui/PageHeader";
import { primaryButtonClass } from "@/shared/ui/form";
import {
  getDisclosurePdf,
  getPublication,
  listPublications,
  publicationKey,
  publishOffering,
  type PublicationDetail,
  type PublicationStatus,
} from "@/features/offering-documents/api";
import {
  formatTime,
  OfferingFields,
  OfferingHistory,
  OfferingList,
  panelClass,
  PdfDownload,
} from "@/features/offering-documents/components";
import {
  pageSize,
  useDocumentMutation,
  useOfferingSelection,
} from "@/features/offering-documents/hooks";

const labels: Record<PublicationStatus, string> = {
  READY: "공개 대기",
  COMPLETE: "공개 완료",
};
const filters: PublicationStatus[] = ["READY", "COMPLETE"];
const subscriptionLabels = {
  SCHEDULED: "청약 예정",
  OPEN: "청약 중",
  CLOSED: "청약 마감",
  CANCELLED: "청약 취소",
} as const;

function subscriptionLabel(
  offering: Pick<
    PublicationDetail,
    "settlement" | "status" | "publicationStatus" | "opensAt" | "closesAt"
  >,
  checkedAt: number,
) {
  const status = offering.settlement?.subscriptionStatus;
  if (status && status in subscriptionLabels) {
    return subscriptionLabels[status as keyof typeof subscriptionLabels];
  }
  if (offering.publicationStatus !== "COMPLETE") return "—";
  switch (offering.status) {
    case "CANCELLED":
      return subscriptionLabels.CANCELLED;
    case "CLOSED":
    case "ALLOCATED":
    case "PAYMENT_CONFIRMED":
    case "COMPLETED":
      return subscriptionLabels.CLOSED;
    case "PUBLISHED":
    case "OPEN":
      if (offering.opensAt && offering.closesAt) {
        if (checkedAt < Date.parse(offering.opensAt))
          return subscriptionLabels.SCHEDULED;
        return checkedAt < Date.parse(offering.closesAt)
          ? subscriptionLabels.OPEN
          : subscriptionLabels.CLOSED;
      }
      return "—";
    default:
      return "—";
  }
}

function PublicationDetails({
  id,
  data,
  checkedAt,
}: {
  id: string;
  data: PublicationDetail;
  checkedAt: number;
}) {
  const { mutation, forbidden, retryInput } = useDocumentMutation(
    (key, version: number) => publishOffering(id, key, version),
  );
  const { publishing } = useReviewerTour();
  const [dialog, setDialog] = useState<"preview" | "publish" | null>(null);
  const [params, setParams] = useSearchParams();
  const guideAvailable =
    id === "ad010000-0000-4000-8000-000000000101" ||
    id === "ad010000-0000-4000-8000-000000000102" ||
    id === "ad110001-0000-4000-8000-000000000101" ||
    id === "ad120001-0000-4000-8000-000000000101";
  const guided = guideAvailable && params.get("guide") === "wo101";
  const version = data.version;
  const canPublish =
    version !== undefined &&
    data.status === "FILING_APPROVED" &&
    data.publicationStatus === "READY" &&
    Boolean(data.disclosureFileUrl);
  const canSubscribeNow =
    Boolean(data.opensAt && data.closesAt) &&
    Date.parse(data.opensAt ?? "") <= checkedAt &&
    checkedAt < Date.parse(data.closesAt ?? "");
  const publishLabel = canSubscribeNow ? "청약 시작" : "상품 공개";
  const publishedId =
    mutation.data?.offeringId ??
    (data.publicationStatus === "COMPLETE" ? data.offeringId : undefined);

  return (
    <>
      <WorkspaceTabs
        tabs={[
          {
            label: "기본 정보",
            content: (
              <OfferingFields
                rows={[
                  ["공모", data.title],
                  ["기업", data.companyName],
                  [
                    "공개 상태",
                    data.publicationStatus &&
                      (labels[data.publicationStatus as PublicationStatus] ??
                        data.publicationStatus),
                  ],
                  ["모집 상태", subscriptionLabel(data, checkedAt)],
                  [
                    "모집금액",
                    data.offeringAmount ? formatWon(data.offeringAmount) : null,
                  ],
                ]}
              />
            ),
          },
          {
            label: "투자설명서",
            content: (
              <>
                <OfferingFields
                  rows={[["투자설명서 버전", data.disclosureVersion]]}
                />
                {data.disclosureFileUrl ? (
                  <PdfDownload
                    label="투자설명서 받기"
                    filename="disclosure.pdf"
                    load={() => getDisclosurePdf(id)}
                  />
                ) : (
                  <p>연결된 투자설명서 PDF가 없습니다.</p>
                )}
              </>
            ),
          },
          {
            label: "투자위험·권리",
            content: (
              <OfferingFields
                rows={[
                  ["투자위험 요약", data.riskSummary ?? ""],
                  ["투자자 권리", ""],
                ]}
              />
            ),
          },
          {
            label: "공개 정보",
            content: (
              <OfferingFields
                rows={[
                  ["상품명", data.title],
                  ["기업명", data.companyName],
                  ["상품 유형", data.productType],
                  [
                    "목표 좌수",
                    data.targetQuantity
                      ? formatUnits(data.targetQuantity)
                      : null,
                  ],
                  [
                    "1좌 금액",
                    data.unitPrice ? formatWon(data.unitPrice) : null,
                  ],
                  [
                    "개인 청약 한도",
                    data.subscriptionLimit
                      ? formatUnits(data.subscriptionLimit)
                      : null,
                  ],
                  ["공개 시각", formatTime(data.publishedAt)],
                ]}
              />
            ),
          },
          {
            label: "청약 일정",
            content: (
              <OfferingFields
                rows={[
                  ["청약 시작", formatTime(data.opensAt)],
                  ["청약 마감", formatTime(data.closesAt)],
                ]}
              />
            ),
          },
          {
            label: "처리 이력",
            content: data.history?.length ? (
              <OfferingHistory history={data.history} />
            ) : (
              <p>조회할 처리 이력이 없습니다.</p>
            ),
          },
        ]}
      />
      {mutation.error && <p role="alert">{mutation.error.message}</p>}
      {mutation.data && <p role="status">공모상품이 공개됐습니다.</p>}
      <div className="flex flex-wrap items-center gap-3">
        {guideAvailable &&
          !guided &&
          canSubscribeNow &&
          (canPublish || publishedId) && (
            <button
              type="button"
              className="rounded-lg border border-line px-4 py-2 font-bold text-brand"
              onClick={() => {
                setParams((current) => {
                  const next = new URLSearchParams(current);
                  next.set("id", id);
                  next.set("guide", "wo101");
                  return next;
                });
              }}
            >
              시연 가이드 시작
            </button>
          )}
        <button
          type="button"
          className="rounded-lg border border-line px-4 py-2 font-bold text-brand"
          onClick={() => setDialog("preview")}
        >
          MTS 공개 정보 미리보기
        </button>
        {canPublish && !mutation.data && !forbidden && (
          <button
            type="button"
            className={primaryButtonClass}
            disabled={mutation.isPending}
            data-reviewer-publish={canSubscribeNow || undefined}
            onClick={() => {
              if (retryInput !== undefined) mutation.mutate(retryInput);
              else setDialog("publish");
            }}
          >
            {mutation.isPending
              ? "공개 중…"
              : retryInput !== undefined
                ? "같은 요청 다시 보내기"
                : publishLabel}
          </button>
        )}
        {publishedId && (
          <a
            data-reviewer-mts-link={canSubscribeNow || undefined}
            className={`ml-auto inline-flex items-center justify-center text-center ${primaryButtonClass}`}
            href={mtsHref(
              `subscriptions/${encodeURIComponent(publishedId)}${publishing ? reviewerTourQuery : guided ? "?guide=wo101" : ""}`,
            )}
          >
            {canSubscribeNow ? "MTS에서 청약해보기" : "MTS에서 상품 보기"}
          </a>
        )}
      </div>
      {dialog === "preview" && (
        <WorkspaceDialog
          title="MTS 공개 정보 미리보기"
          onClose={() => setDialog(null)}
        >
          <OfferingFields
            rows={[
              ["공모상품명", data.title],
              ["기업명", data.companyName],
              [
                "모집금액",
                data.offeringAmount ? formatWon(data.offeringAmount) : null,
              ],
              ["1좌 금액", data.unitPrice ? formatWon(data.unitPrice) : null],
              ["청약 시작", formatTime(data.opensAt)],
              ["청약 마감", formatTime(data.closesAt)],
              ["투자위험 요약", data.riskSummary],
            ]}
          />
        </WorkspaceDialog>
      )}
      {dialog === "publish" && canPublish && (
        <WorkspaceDialog title="공모상품 공개" onClose={() => setDialog(null)}>
          <p className="mb-4">현재 공모 정보를 투자자에게 공개하시겠습니까?</p>
          <button
            type="button"
            className={primaryButtonClass}
            data-reviewer-publish-confirm={canSubscribeNow || undefined}
            onClick={() => {
              setDialog(null);
              mutation.mutate(version);
            }}
          >
            {publishLabel}
          </button>
        </WorkspaceDialog>
      )}
      {guided && !publishing && <BrokerDemoGuide step="wo101" />}
    </>
  );
}

export function LivePublishWorkspace() {
  const selection = useOfferingSelection(filters);
  const { status, page } = selection;
  const list = useQuery({
    queryKey: [...publicationKey, "list", status, page],
    queryFn: ({ signal }) =>
      listPublications(
        { status, page, size: pageSize, includeSettlement: true },
        signal,
      ),
  });
  const id = selection.id || list.data?.items?.[0]?.offeringId || "";
  const detail = useQuery({
    queryKey: [...publicationKey, "detail", id],
    queryFn: ({ signal }) => getPublication(id, signal, true),
    enabled: Boolean(id),
  });
  return (
    <>
      <PageHeader
        title="공모상품 공개 관리"
        breadcrumbs={[{ label: "발행·공모" }, { label: "공모상품 공개 관리" }]}
      />
      <WorkspaceStatusTabs
        labels={labels}
        value={status ?? ""}
        onChange={(value) => selection.update("status", value)}
      />
      <div className="space-y-5">
        <div data-reviewer-publication-list>
          <OfferingList
            title="공개 목록"
            showStatusTabs={false}
            selection={{ ...selection, id }}
            labels={labels}
            items={list.data?.items}
            totalCount={list.data?.totalCount}
            statusOf={(item) => item.publicationStatus}
            pending={list.isPending}
            error={list.error}
            table={{
              className: "min-w-[1040px]",
              columns: [
                "상품번호",
                "상품명",
                "기업명",
                "상품 유형",
                "공모 모집금액",
                "청약 기간",
                "공개 상태",
                "모집 상태",
              ],
              cells: (item) => [
                item.offeringId,
                item.title ?? "",
                item.companyName ?? "",
                item.productType ?? "",
                item.offeringAmount ? formatWon(item.offeringAmount) : "",
                [formatTime(item.opensAt), formatTime(item.closesAt)]
                  .filter(Boolean)
                  .join(" ~ "),
                item.publicationStatus ? (
                  <Badge>
                    {labels[item.publicationStatus as PublicationStatus] ??
                      item.publicationStatus}
                  </Badge>
                ) : (
                  ""
                ),
                subscriptionLabel(item, list.dataUpdatedAt),
              ],
            }}
          />
        </div>
        <section className={panelClass}>
          <h2 className="font-bold">공모상품 공개 상세</h2>
          {!id && <p>목록에서 공모를 선택해 주세요.</p>}
          {id && detail.isPending && (
            <p role="status">상세 내용을 불러오는 중입니다.</p>
          )}
          {detail.error && <p role="alert">{detail.error.message}</p>}
          {detail.data && !detail.error && (
            <PublicationDetails
              key={id}
              data={detail.data}
              id={id}
              checkedAt={detail.dataUpdatedAt}
            />
          )}
        </section>
      </div>
    </>
  );
}
