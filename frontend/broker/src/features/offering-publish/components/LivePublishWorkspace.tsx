import { useQuery } from "@tanstack/react-query";
import { formatWon } from "@/shared/lib/money";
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

function PublicationDetails({
  id,
  data,
}: {
  id: string;
  data: PublicationDetail;
}) {
  const { mutation, forbidden, retryInput } = useDocumentMutation(
    (key, version: number) => publishOffering(id, key, version),
  );
  const version = data.version;
  const canPublish =
    version !== undefined &&
    data.status === "FILING_APPROVED" &&
    data.publicationStatus === "READY" &&
    Boolean(data.disclosureFileUrl);

  return (
    <>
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
          [
            "모집금액",
            data.offeringAmount ? formatWon(data.offeringAmount) : null,
          ],
          ["청약 시작", formatTime(data.opensAt)],
          ["청약 마감", formatTime(data.closesAt)],
          ["공개 시각", formatTime(data.publishedAt)],
          ["투자설명서 버전", data.disclosureVersion],
          ["위험 요약", data.riskSummary],
        ]}
      />
      {data.disclosureFileUrl && (
        <PdfDownload
          label="투자설명서 받기"
          filename="disclosure.pdf"
          load={() => getDisclosurePdf(id)}
        />
      )}
      <OfferingHistory history={data.history} />
      {mutation.error && <p role="alert">{mutation.error.message}</p>}
      {mutation.data && <p role="status">공모상품이 공개됐습니다.</p>}
      {canPublish && !mutation.data && !forbidden && (
        <div>
          <button
            type="button"
            className={primaryButtonClass}
            disabled={mutation.isPending}
            onClick={() => {
              if (retryInput !== undefined) mutation.mutate(retryInput);
              else if (window.confirm("이 공모상품을 투자자에게 공개할까요?"))
                mutation.mutate(version);
            }}
          >
            {mutation.isPending
              ? "공개 중…"
              : retryInput !== undefined
                ? "같은 요청 다시 보내기"
                : "상품 공개"}
          </button>
        </div>
      )}
    </>
  );
}

export function LivePublishWorkspace() {
  const selection = useOfferingSelection(filters);
  const { status, page } = selection;
  const list = useQuery({
    queryKey: [...publicationKey, "list", status, page],
    queryFn: ({ signal }) =>
      listPublications({ status, page, size: pageSize }, signal),
  });
  const id = selection.id || list.data?.items?.[0]?.offeringId || "";
  const detail = useQuery({
    queryKey: [...publicationKey, "detail", id],
    queryFn: ({ signal }) => getPublication(id, signal),
    enabled: Boolean(id),
  });
  return (
    <>
      <PageHeader
        title="공모상품 공개 관리"
        breadcrumbs={[{ label: "발행·공모" }, { label: "공모상품 공개 관리" }]}
      />
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(380px,0.85fr)_minmax(0,2fr)]">
        <OfferingList
          title="공개 목록"
          selection={{ ...selection, id }}
          labels={labels}
          items={list.data?.items}
          totalCount={list.data?.totalCount}
          statusOf={(item) => item.publicationStatus}
          pending={list.isPending}
          error={list.error}
        />
        <section className={panelClass}>
          <h2 className="font-bold">공모상품 공개 상세</h2>
          {!id && <p>목록에서 공모를 선택해 주세요.</p>}
          {id && detail.isPending && (
            <p role="status">상세 내용을 불러오는 중입니다.</p>
          )}
          {detail.error && <p role="alert">{detail.error.message}</p>}
          {detail.data && !detail.error && (
            <PublicationDetails key={id} data={detail.data} id={id} />
          )}
        </section>
      </div>
    </>
  );
}
