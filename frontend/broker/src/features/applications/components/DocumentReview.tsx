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
          const viewed = viewedIds.has(doc.id);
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
                      disabled={busy || !viewed || doc.status === "CONFIRMED"}
                      title={
                        !viewed ? "원본을 먼저 열어 대조해 주세요." : undefined
                      }
                      onClick={() => changeStatus(doc.id, "CONFIRMED")}
                      className="h-8 rounded-lg bg-accent px-3 text-small font-bold text-white transition hover:brightness-95 disabled:cursor-not-allowed disabled:bg-[#c9d6ea]"
                    >
                      확인 완료
                    </button>
                    <button
                      type="button"
                      disabled={busy || doc.status === "NEEDS_FIX"}
                      onClick={() => changeStatus(doc.id, "NEEDS_FIX")}
                      className="h-8 rounded-lg border border-line px-3 text-small font-bold text-foreground/80 transition hover:border-up hover:text-up disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      보완 필요
                    </button>
                  </div>
                )}
              </div>

              {open && (
                <div className="mb-4 grid gap-3 md:grid-cols-2">
                  <div className="flex min-h-[180px] flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-line bg-[#f7f9fc] text-center">
                    <FileTextIcon
                      className="h-10 w-10 text-muted"
                      strokeWidth={1.2}
                    />
                    <p className="text-body font-bold text-foreground/80">
                      원본 문서
                    </p>
                    <p className="text-small text-muted">{doc.name}.pdf</p>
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
