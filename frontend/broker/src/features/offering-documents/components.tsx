import { useMutation } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { formatKstDateTime } from "@/shared/lib/datetime";
import { Badge } from "@/shared/ui/Badge";
import {
  WorkspaceStatusTabs,
  WorkspaceTable,
} from "@/shared/ui/WorkspacePanels";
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
  showStatusTabs = true,
  table,
}: {
  title: string;
  selection: ReturnType<typeof useOfferingSelection>;
  labels: Record<string, string>;
  items?: T[];
  totalCount?: number;
  statusOf: (item: T) => string | undefined;
  pending: boolean;
  error: Error | null;
  showStatusTabs?: boolean;
  table?: {
    columns: string[];
    cells: (item: T) => ReactNode[];
    className: string;
  };
}) {
  const { id, page, status, update } = selection;
  return (
    <section className={panelClass}>
      <h2 className="font-bold">{title}</h2>
      {showStatusTabs && (
        <WorkspaceStatusTabs
          labels={labels}
          value={status ?? ""}
          onChange={(value) => update("status", value)}
        />
      )}
      {pending && <p role="status">공모 목록을 불러오는 중입니다.</p>}
      {error && <p role="alert">{error.message}</p>}
      {!error && items && (
        <>
          <WorkspaceTable
            columns={table?.columns ?? ["공모상품", "기업명", "처리 상태"]}
            className={table?.className}
            selectedId={id}
            onSelect={(id) => update("id", id)}
            rows={items.flatMap((item) => {
              const offeringId = item.offeringId;
              if (!offeringId) return [];
              const itemStatus = statusOf(item);
              return [
                {
                  id: offeringId,
                  cells: table?.cells(item) ?? [
                    item.title ?? offeringId,
                    item.companyName,
                    itemStatus ? (
                      <Badge>{labels[itemStatus] ?? itemStatus}</Badge>
                    ) : null,
                  ],
                },
              ];
            })}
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
    <dl>
      {rows.map(([label, value]) => (
        <div
          key={label}
          className="grid grid-cols-[minmax(110px,0.4fr)_1fr] border-b border-line/70 last:border-0"
        >
          <dt className="bg-[#f4f6fa] px-3 py-2 text-small text-muted">
            {label}
          </dt>
          <dd className="break-words px-3 py-2 text-small font-medium">
            {value ?? "—"}
          </dd>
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
