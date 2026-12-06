import { useQuery } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { PageHeader } from "@/shared/ui/PageHeader";
import { primaryButtonClass } from "@/shared/ui/form";
import {
  filingKey,
  getFiling,
  getFilingPdf,
  listFilings,
  uploadFiling,
  type AttachmentType,
  type FilingDetail,
  type FilingStatus,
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
import { ATTACHMENT_TOTAL_MAX_BYTES } from "../types";

const labels: Record<FilingStatus, string> = {
  PENDING: "신고 대기",
  SUBMITTED: "신고 완료",
};
const filters: FilingStatus[] = ["PENDING", "SUBMITTED"];
const attachmentLabels: Record<AttachmentType, string> = {
  FILING: "증권신고서",
  DISCLOSURE: "투자설명서",
  IP_VALUATION: "IP 가치평가서",
};
const pdf = z
  .file()
  .min(1)
  .refine(
    (file) =>
      file.type === "application/pdf" ||
      file.name.toLowerCase().endsWith(".pdf"),
    "PDF 파일을 선택해 주세요.",
  );
const intake = z
  .object({ filing: pdf, disclosure: pdf, ipValuation: pdf.optional() })
  .refine(
    ({ filing, disclosure, ipValuation }) =>
      filing.size + disclosure.size + (ipValuation?.size ?? 0) <=
      ATTACHMENT_TOTAL_MAX_BYTES,
    { message: "첨부 파일은 합계 10 MiB 이하여야 합니다." },
  );

function SubmitFiling({ id, available }: { id: string; available: boolean }) {
  const form = useForm<{
    filing: FileList;
    disclosure: FileList;
    ipValuation: FileList;
  }>();
  const { mutation, forbidden, retryInput } = useDocumentMutation(
    (key, files: z.output<typeof intake>) => uploadFiling(id, key, files),
  );
  const fields = [
    { name: "filing", label: "증권신고서", required: true },
    { name: "disclosure", label: "투자설명서", required: true },
    { name: "ipValuation", label: "IP 가치평가서 (선택)", required: false },
  ] as const;

  return (
    <div className="space-y-3">
      {mutation.error && <p role="alert">{mutation.error.message}</p>}
      {mutation.data && (
        <p role="status">
          신고가 등록됐습니다. 등록 시각{" "}
          {formatTime(mutation.data.registeredAt)}
        </p>
      )}
      {available && !forbidden && retryInput && (
        <button
          type="button"
          className={primaryButtonClass}
          onClick={() => mutation.mutate(retryInput)}
        >
          같은 요청 다시 보내기
        </button>
      )}
      {available && !mutation.data && !forbidden && !retryInput && (
        <form
          onSubmit={form.handleSubmit((values) => {
            form.clearErrors();
            const input = intake.safeParse({
              filing: values.filing?.item(0),
              disclosure: values.disclosure?.item(0),
              ipValuation: values.ipValuation?.item(0) ?? undefined,
            });
            if (!input.success) {
              form.setError("root", {
                message: input.error.issues[0]?.path.length
                  ? "필수 첨부를 확인하고 PDF 파일을 선택해 주세요."
                  : input.error.issues[0]?.message,
              });
              return;
            }
            mutation.mutate(input.data);
          })}
        >
          <fieldset disabled={mutation.isPending} className="space-y-3">
            <legend className="mb-2 font-bold">신고 제출</legend>
            {fields.map(({ name, label, required }) => (
              <label key={name} className="block">
                {label}
                <input
                  type="file"
                  accept="application/pdf,.pdf"
                  required={required}
                  className="block w-full"
                  {...form.register(name)}
                />
              </label>
            ))}
            {form.formState.errors.root && (
              <p role="alert">{form.formState.errors.root.message}</p>
            )}
            <button type="submit" className={primaryButtonClass}>
              {mutation.isPending ? "제출 중…" : "신고 제출"}
            </button>
          </fieldset>
        </form>
      )}
    </div>
  );
}

function FilingDetails({ id, data }: { id: string; data: FilingDetail }) {
  const attachments = data.attachments ?? [];
  return (
    <>
      <OfferingFields
        rows={[
          ["공모", data.title],
          ["기업", data.companyName],
          [
            "신고 상태",
            data.submissionStatus &&
              (labels[data.submissionStatus as FilingStatus] ??
                data.submissionStatus),
          ],
          ["신고 참조 번호", data.reference],
          ["제출 시각", formatTime(data.submittedAt)],
          ["효력 발생 시각", formatTime(data.effectiveAt)],
        ]}
      />
      {(attachments.length > 0 || data.fileUrl) && (
        <section>
          <h3 className="font-bold">신고 첨부</h3>
          {attachments.map(({ type, fileName, fileUrl }) => (
            <PdfDownload
              key={type}
              label={attachmentLabels[type]}
              filename={fileName}
              load={() =>
                getFilingPdf(
                  id,
                  fileUrl.endsWith(`/attachments/${type}`) ? type : undefined,
                )
              }
            />
          ))}
          {attachments.length === 0 && data.fileUrl && (
            <PdfDownload
              label="증권신고서"
              filename="filing.pdf"
              load={() => getFilingPdf(id)}
            />
          )}
        </section>
      )}
      <OfferingHistory history={data.history} />
      <SubmitFiling id={id} available={data.submissionStatus === "PENDING"} />
    </>
  );
}

export function LiveFilingWorkspace() {
  const selection = useOfferingSelection(filters);
  const { id, status, page } = selection;
  const list = useQuery({
    queryKey: [...filingKey, "list", status, page],
    queryFn: ({ signal }) =>
      listFilings({ status, page, size: pageSize }, signal),
  });
  const detail = useQuery({
    queryKey: [...filingKey, "detail", id],
    queryFn: ({ signal }) => getFiling(id, signal),
    enabled: Boolean(id),
  });
  return (
    <>
      <PageHeader
        title="증권신고 관리"
        breadcrumbs={[{ label: "발행·공모" }, { label: "증권신고 관리" }]}
      />
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(320px,0.9fr)_minmax(0,1.7fr)]">
        <OfferingList
          title="신고 목록"
          selection={selection}
          labels={labels}
          items={list.data?.items}
          totalCount={list.data?.totalCount}
          statusOf={(item) => item.submissionStatus}
          pending={list.isPending}
          error={list.error}
        />
        <section className={panelClass}>
          <h2 className="font-bold">증권신고 상세</h2>
          {!id && <p>목록에서 공모를 선택해 주세요.</p>}
          {id && detail.isPending && (
            <p role="status">상세 내용을 불러오는 중입니다.</p>
          )}
          {detail.error && <p role="alert">{detail.error.message}</p>}
          {detail.data && !detail.error && (
            <FilingDetails key={id} data={detail.data} id={id} />
          )}
        </section>
      </div>
    </>
  );
}
