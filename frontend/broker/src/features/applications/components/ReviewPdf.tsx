import { useMutation } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { ChevronDownIcon, DownloadIcon, FileTextIcon } from "@/shared/ui/icons";
import { getReviewDocumentPdf } from "../api";

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

async function loadPreview(reviewId: string, documentId: string) {
  try {
    return {
      file: await getReviewDocumentPdf(reviewId, documentId),
      bundled: false,
    };
  } catch (error) {
    if (!uuid.test(reviewId) || !uuid.test(documentId)) throw error;
    const response = await fetch(
      `${import.meta.env.BASE_URL}showcase-pdf/${reviewId}/${documentId}.pdf`,
    );
    if (
      !response.ok ||
      response.headers.get("content-type")?.split(";")[0] !== "application/pdf"
    ) {
      throw error;
    }
    return { file: await response.blob(), bundled: true };
  }
}

export function ReviewPdf({
  reviewId,
  documentId,
}: {
  reviewId: string;
  documentId: string;
}) {
  const [url, setUrl] = useState<string>();
  const preview = useMutation({
    mutationFn: () => loadPreview(reviewId, documentId),
    onSuccess: ({ file }) => setUrl(URL.createObjectURL(file)),
  });

  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );

  return (
    <div className="my-2 space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-brand/20 bg-brand-soft px-3 py-2 text-small font-semibold text-brand transition-colors hover:border-brand/40 hover:bg-brand/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-wait disabled:opacity-70"
          aria-expanded={Boolean(url)}
          aria-busy={preview.isPending}
          disabled={preview.isPending}
          onClick={() => (url ? setUrl(undefined) : preview.mutate())}
        >
          <FileTextIcon className="size-4 shrink-0" />
          {url
            ? "PDF 닫기"
            : preview.isPending
              ? "PDF 불러오는 중…"
              : "PDF 보기"}
          <ChevronDownIcon
            className={`size-3.5 shrink-0 transition-transform motion-reduce:transition-none ${url ? "rotate-180" : ""}`}
          />
        </button>
        {url && (
          <a
            className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-line bg-white px-3 py-2 text-small font-semibold text-brand transition-colors hover:bg-brand-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            href={url}
            download="사업-제출-서류.pdf"
          >
            <DownloadIcon className="size-4 shrink-0" />
            PDF 저장
          </a>
        )}
      </div>
      {url && preview.data?.bundled && (
        <p className="text-small">
          프런트에 포함된 가상 시연용 사업계획서예요.
        </p>
      )}
      {url && (
        <iframe
          className="h-[560px] w-full rounded border border-line"
          title="제출 서류 PDF"
          src={url}
        />
      )}
      {!url && preview.error && <p role="alert">{preview.error.message}</p>}
    </div>
  );
}
