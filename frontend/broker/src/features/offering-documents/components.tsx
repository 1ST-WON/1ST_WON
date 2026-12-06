import { useMutation } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { formatKstDateTime } from "@/shared/lib/datetime";
import { Badge } from "@/shared/ui/Badge";
import { pageSize, useOfferingSelection } from "./hooks";

export const panelClass =
  "space-y-4 rounded-2xl border border-line bg-white p-5 shadow-card";

type ListItem = {
  offeringId?: string;
  title?: string;
  companyName?: string | null;
};

export function OfferingList<T extends ListItem>({
  title,
  selection,
  labels,
  items,
  totalCount,
  statusOf,
  pending,
  error,
}: {
  title: string;
  selection: ReturnType<typeof useOfferingSelection>;
  labels: Record<string, string>;
  items?: T[];
  totalCount?: number;
  statusOf: (item: T) => string | undefined;
  pending: boolean;
  error: Error | null;
}) {
  const { id, page, status, update } = selection;
  return (
    <section className={panelClass}>
      <h2 className="font-bold">{title}</h2>
      <label className="block">
        상태
        <select
          className="ml-2 rounded border border-line p-1"
          value={status ?? ""}
          onChange={(event) => update("status", event.target.value)}
        >
          <option value="">전체</option>
          {Object.entries(labels).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      {pending && <p role="status">공모 목록을 불러오는 중입니다.</p>}
      {error && <p role="alert">{error.message}</p>}
      {!error && items && (
        <>
          {!items.length && <p>조회할 공모가 없습니다.</p>}
          <ul className="divide-y divide-line">
            {items.map((item) => {
              const offeringId = item.offeringId;
              if (!offeringId) return null;
              const itemStatus = statusOf(item);
              return (
                <li key={offeringId}>
                  <button
                    type="button"
                    aria-pressed={id === offeringId}
                    className="flex w-full flex-wrap justify-between gap-2 py-3 text-left text-brand"
                    onClick={() => update("id", offeringId)}
                  >
                    <span className="break-all">
                      <strong className="block">
                        {item.title ?? offeringId}
                      </strong>
                      {item.companyName && <span>{item.companyName}</span>}
                    </span>
                    {itemStatus && (
                      <Badge>{labels[itemStatus] ?? itemStatus}</Badge>
                    )}
                  </button>
                </li>
              );
            })}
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
              disabled={(page + 1) * pageSize >= (totalCount ?? 0)}
              onClick={() => update("page", String(page + 2))}
            >
              다음
            </button>
          </div>
        </>
      )}
    </section>
  );
}

export function OfferingFields({ rows }: { rows: Array<[string, ReactNode]> }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-2">
      {rows.map(([label, value]) => (
        <div key={label} className="contents">
          <dt>{label}</dt>
          <dd className="break-words">{value ?? "—"}</dd>
        </div>
      ))}
    </dl>
  );
}

const historyLabels: Record<string, string> = {
  FILING_SUBMITTED: "증권신고 제출",
  DISCLOSURE_REGISTERED: "투자설명서 등록",
  DISCLOSURE_REPLACED: "투자설명서 교체",
  PUBLISHED: "상품 공개",
};

export function formatTime(value?: string | null) {
  return value ? formatKstDateTime(value) : null;
}

export function OfferingHistory({
  history,
}: {
  history?: { action?: string; at?: string | null }[];
}) {
  if (!history?.length) return null;
  return (
    <section>
      <h3 className="font-bold">처리 이력</h3>
      <ul className="list-inside list-disc">
        {history.map(
          ({ action, at }) =>
            action && (
              <li key={`${action}:${at}`}>
                {historyLabels[action] ?? action}
                {at && ` · ${formatTime(at)}`}
              </li>
            ),
        )}
      </ul>
    </section>
  );
}

export function PdfDownload({
  label,
  filename,
  load,
}: {
  label: string;
  filename: string;
  load: () => Promise<Blob>;
}) {
  const download = useMutation({
    mutationFn: load,
    onSuccess: (file) => {
      const url = URL.createObjectURL(file);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = filename;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
    },
  });
  return (
    <div>
      <button
        type="button"
        className="text-brand underline"
        disabled={download.isPending}
        onClick={() => download.mutate()}
      >
        {download.isPending ? "PDF 받는 중…" : label}
      </button>
      {download.error && <p role="alert">{download.error.message}</p>}
    </div>
  );
}
