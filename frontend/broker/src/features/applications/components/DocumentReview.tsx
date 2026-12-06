import { useState, useTransition } from "react";
import { formatKstDate } from "@/shared/lib/datetime";
import { Card } from "@/shared/ui/Card";
import { ChevronDownIcon, FileTextIcon } from "@/shared/ui/icons";
import {
  recordDocumentViewAction,
  updateDocumentStatusAction,
} from "../actions";
import {
  DOCUMENT_STATUS_LABELS,
  type ApplicationDocument,
  type DocumentStatus,
} from "../types";

const statusStyles: Record<DocumentStatus, string> = {
  UNCHECKED: "bg-[#eef1f5] text-foreground/70",
  CONFIRMED: "bg-emerald-50 text-emerald-700",
  NEEDS_FIX: "bg-[#fdecee] text-up",
};

interface DocumentReviewProps {
  applicationId: string;
  documents: ApplicationDocument[];
  editable: boolean;
}

export function DocumentReview({
  applicationId,
  documents,
  editable,
}: DocumentReviewProps) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [viewedIds, setViewedIds] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const confirmedCount = documents.filter(
    (doc) => doc.status === "CONFIRMED",
  ).length;

  function toggle(documentId: string) {
    const opening = openId !== documentId;
    setOpenId(opening ? documentId : null);
    if (opening && !viewedIds.has(documentId)) {
      setViewedIds((current) => new Set(current).add(documentId));
      startTransition(async () => {
        await recordDocumentViewAction(applicationId, documentId);
      });
    }
  }

  function changeStatus(documentId: string, status: DocumentStatus) {
    setError(null);
    setPendingId(documentId);
    startTransition(async () => {
      const result = await updateDocumentStatusAction(
        applicationId,
        documentId,
        status,
      );
      if (!result.ok) setError(result.message);
      setPendingId(null);
    });
  }

  return (
    <Card
      title="서류 검토"
      action={
        <span className="text-small text-muted">
          확인 완료{" "}
          <span className="font-bold tabular-nums text-accent">
            {confirmedCount} / {documents.length}
          </span>
        </span>
      }
    >
      {error && (
        <p
          role="alert"
          className="mb-3 rounded-xl bg-[#fdecee] px-4 py-2.5 text-small font-medium text-up"
        >
          {error}
        </p>
      )}
      <ul className="divide-y divide-line border-y border-line">
        {documents.map((doc) => {
          const open = openId === doc.id;
          const busy = pendingId === doc.id;
          return (
            <li key={doc.id}>
              <div className="flex flex-wrap items-center gap-3 py-3">
                <button
                  type="button"
                  onClick={() => toggle(doc.id)}
                  aria-expanded={open}
                  className="flex min-w-0 flex-1 items-center gap-3 text-left"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-accent">
                    <FileTextIcon className="h-[18px] w-[18px]" />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-body font-bold">
                      {doc.name}
                    </span>
                    <span className="text-small text-muted tabular-nums">
                      제출 {formatKstDate(doc.submittedAt)}
                    </span>
                  </span>
                  <ChevronDownIcon
                    className={`ml-1 h-4 w-4 shrink-0 text-muted transition-transform ${open ? "rotate-180" : ""}`}
                  />
                </button>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-caption font-bold ${statusStyles[doc.status]}`}
                >
                  {DOCUMENT_STATUS_LABELS[doc.status]}
                </span>
                {editable && (
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      disabled={busy}
                      aria-pressed={doc.status === "CONFIRMED"}
                      onClick={() =>
                        changeStatus(
                          doc.id,
                          doc.status === "CONFIRMED"
                            ? "UNCHECKED"
                            : "CONFIRMED",
                        )
                      }
                      className="h-8 rounded-lg bg-accent px-3 text-small font-bold text-white transition hover:brightness-95 disabled:cursor-not-allowed disabled:bg-[#c9d6ea] aria-pressed:bg-navy aria-pressed:shadow-[inset_0_2px_4px_rgb(0_0_0/0.25)]"
                    >
                      확인 완료
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      aria-pressed={doc.status === "NEEDS_FIX"}
                      onClick={() =>
                        changeStatus(
                          doc.id,
                          doc.status === "NEEDS_FIX"
                            ? "UNCHECKED"
                            : "NEEDS_FIX",
                        )
                      }
                      className="h-8 rounded-lg border border-line px-3 text-small font-bold text-foreground/80 transition hover:border-up hover:text-up disabled:cursor-not-allowed disabled:opacity-40 aria-pressed:border-up aria-pressed:bg-[#fdecee] aria-pressed:text-up"
                    >
                      보완 필요
                    </button>
                  </div>
                )}
              </div>

              {open && (
                <div className="mb-4 grid gap-3 md:grid-cols-2">
                  <div className="flex items-start justify-center rounded-xl border border-line bg-[#e9edf3] p-3">
                    <div
                      role="img"
                      aria-label={`${doc.name} 원본 미리보기`}
                      className="relative aspect-[1/1.35] w-full max-w-[260px] overflow-hidden rounded-sm bg-white px-5 py-6 shadow-[0_2px_10px_rgb(18_63_109/0.18)]"
                    >
                      <p className="text-center text-body font-bold tracking-[0.3em]">
                        {doc.name}
                      </p>
                      <div className="mx-auto mt-1 h-px w-2/3 bg-foreground/60" />
                      <dl className="mt-4 flex flex-col gap-1.5 text-[10px] leading-tight">
                        {doc.ocr.slice(0, 4).map((field) => (
                          <div
                            key={field.label}
                            className="grid grid-cols-[56px_1fr] gap-2 border-b border-line pb-1"
                          >
                            <dt className="text-muted">{field.label}</dt>
                            <dd className="truncate font-medium">
                              {field.value}
                            </dd>
                          </div>
                        ))}
                      </dl>
                      <div className="mt-4 flex flex-col gap-1.5">
                        {[100, 92, 96, 70, 88, 60].map((width, index) => (
                          <span
                            key={index}
                            className="h-[3px] rounded-full bg-[#dde3ec]"
                            style={{ width: `${width}%` }}
                          />
                        ))}
                      </div>
                      <div className="absolute bottom-5 right-5 flex h-11 w-11 -rotate-12 items-center justify-center rounded-full border-2 border-up/70 text-[9px] font-bold leading-tight text-up/70">
                        직인
                      </div>
                      <p className="absolute bottom-6 left-5 text-[9px] text-muted">
                        제출 {formatKstDate(doc.submittedAt)}
                      </p>
                    </div>
                  </div>
                  <div className="rounded-xl border border-line">
                    <p className="border-b border-line bg-[#f1f4f9] px-4 py-2 text-small font-bold text-muted">
                      OCR 추출값
                    </p>
                    <dl className="divide-y divide-line">
                      {doc.ocr.map((field) => (
                        <div
                          key={field.label}
                          className="flex gap-3 px-4 py-2.5 text-small"
                        >
                          <dt className="w-28 shrink-0 text-muted">
                            {field.label}
                          </dt>
                          <dd className="font-medium">{field.value}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
