import Link from "@/shared/ui/Link";
import { RefreshIcon, SearchIcon } from "@/shared/ui/icons";
import { VIEW_PATH, VIEW_TABS, distHref, type DistView } from "../tabs";
import { StatusText, type StatusTone } from "@/shared/ui/StatusText";
import {
  PAY_ITEM_LABELS,
  REPORT_STATUS_LABELS,
  ROUND_DISPLAY_LABELS,
  type DistQuery,
  type PayItemStatus,
  type ReportStatus,
  type RoundDisplay,
} from "../types";

export {
  InfoRows,
  Timeline,
  panel,
} from "@/features/trade-settlement/components/ui";

// ── 상태 표시: 색 점과 굵은 글자 ──

const REPORT_TONE: Record<ReportStatus, StatusTone> = {
  SUBMITTED: "neutral",
  REVIEWING: "progress",
  APPROVED: "done",
  REJECTED: "fail",
};

const PAY_ITEM_TONE: Record<PayItemStatus, StatusTone> = {
  PENDING: "neutral",
  PAID: "done",
  FAILED: "fail",
};

export function ReportStatusText({ status }: { status: ReportStatus }) {
  return (
    <StatusText tone={REPORT_TONE[status]}>
      {REPORT_STATUS_LABELS[status]}
    </StatusText>
  );
}

export function PayItemText({ status }: { status: PayItemStatus }) {
  return (
    <StatusText tone={PAY_ITEM_TONE[status]}>
      {PAY_ITEM_LABELS[status]}
    </StatusText>
  );
}

const ROUND_TONE: Record<RoundDisplay, StatusTone> = {
  CALCULATED: "neutral",
  AWAITING_REQUEST: "neutral",
  REQUEST_RECEIVED: "progress",
  COMPLETED: "done",
  NO_PAYOUT: "done",
  ON_HOLD: "caution",
};

export function RoundStatusText({ display }: { display: RoundDisplay }) {
  return (
    <StatusText tone={ROUND_TONE[display]}>
      {ROUND_DISPLAY_LABELS[display]}
    </StatusText>
  );
}

// ── 상태 탭 ──

export function DistTabs({
  view,
  counts,
  query,
}: {
  view: DistView;
  counts: Record<string, number>;
  query: DistQuery;
}) {
  const tabs = [{ key: "ALL", label: "전체" }, ...VIEW_TABS[view]];
  return (
    <nav aria-label="상태별 보기" className="border-b border-line">
      <ul className="flex flex-wrap">
        {tabs.map((tab, index) => {
          const selected = (query.tab ?? "ALL") === tab.key;
          return (
            <li key={tab.key} className="flex items-stretch">
              {index > 0 && (
                <span aria-hidden="true" className="my-3 w-px bg-line" />
              )}
              <Link
                href={distHref(view, query, {
                  tab: tab.key === "ALL" ? undefined : tab.key,
                  page: 1,
                })}
                aria-current={selected ? "page" : undefined}
                className={`-mb-px flex items-center gap-2 border-b-[3px] px-7 py-3 text-lead transition-colors ${
                  selected
                    ? "border-accent font-bold text-accent"
                    : "border-transparent font-medium text-foreground/75 hover:text-accent"
                }`}
              >
                {tab.label}
                <span className="tabular-nums">{counts[tab.key] ?? 0}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

// ── 검색 필터 ──

const fieldClass =
  "h-11 rounded-lg border border-line bg-white px-3 text-small font-normal outline-none transition focus:border-accent focus:shadow-[0_0_0_3px_rgb(36_130_197/0.12)]";

export function DistFilters({
  view,
  query,
  dateLabel,
}: {
  view: DistView;
  query: DistQuery;
  dateLabel: string;
}) {
  const path = VIEW_PATH[view];
  return (
    <form
      action={path}
      method="get"
      className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-2xl border border-line bg-white px-6 py-4 shadow-card"
    >
      {query.tab && <input type="hidden" name="tab" value={query.tab} />}
      <label className="flex items-center gap-3 text-body font-bold">
        상품명
        <input
          name="title"
          defaultValue={query.title}
          placeholder="상품명 입력"
          className={`${fieldClass} w-[170px]`}
        />
      </label>
      <label className="flex items-center gap-3 text-body font-bold">
        기업명
        <input
          name="company"
          defaultValue={query.company}
          placeholder="기업명 입력"
          className={`${fieldClass} w-[150px]`}
        />
      </label>
      <div className="flex items-center gap-2 text-body font-bold">
        <span>{dateLabel}</span>
        <input
          type="date"
          name="from"
          defaultValue={query.from}
          aria-label={`${dateLabel} 시작`}
          className={fieldClass}
        />
        <span aria-hidden="true" className="text-muted">
          ~
        </span>
        <input
          type="date"
          name="to"
          defaultValue={query.to}
          aria-label={`${dateLabel} 종료`}
          className={fieldClass}
        />
      </div>
      <div className="ml-auto flex gap-2">
        <button
          type="submit"
          className="flex h-11 items-center gap-2 rounded-lg bg-navy px-6 text-body font-bold text-white transition hover:brightness-110"
        >
          <SearchIcon className="h-4 w-4" />
          검색
        </button>
        <Link
          href={path}
          className="flex h-11 items-center gap-2 rounded-lg border border-line px-5 text-body font-bold text-foreground/80 transition hover:border-accent hover:text-accent"
        >
          <RefreshIcon className="h-4 w-4" />
          초기화
        </Link>
      </div>
    </form>
  );
}

// ── 목록 틀(제목·페이지 이동) ──

const pagerButton =
  "flex h-9 min-w-9 items-center justify-center rounded-lg px-2 text-body tabular-nums transition-colors";

export function ListShell({
  view,
  title,
  totalCount,
  query,
  empty,
  children,
}: {
  view: DistView;
  title: string;
  totalCount: number;
  query: DistQuery;
  empty: string;
  children: React.ReactNode;
}) {
  const pageCount = Math.max(1, Math.ceil(totalCount / query.size));
  const pages = Array.from({ length: pageCount }, (_, index) => index + 1);
  return (
    <section
      aria-label={title}
      className="rounded-2xl border border-line bg-white px-4 py-5 shadow-card"
    >
      <h2 className="flex items-baseline gap-3 px-3 text-title font-bold">
        {title}
        <span className="text-small font-normal text-muted">
          총 {totalCount}건
        </span>
      </h2>
      {totalCount === 0 ? (
        <p className="py-20 text-center text-body text-muted">{empty}</p>
      ) : (
        <div className="mt-4 overflow-x-auto">{children}</div>
      )}
      <nav
        aria-label="페이지 이동"
        className="flex items-center justify-center gap-1 pt-5"
      >
        <Link
          href={distHref(view, query, { page: 1 })}
          aria-label="첫 페이지"
          className={`${pagerButton} text-muted hover:text-accent`}
        >
          «
        </Link>
        {pages.map((page) => (
          <Link
            key={page}
            href={distHref(view, query, { page })}
            aria-current={page === query.page ? "page" : undefined}
            className={`${pagerButton} font-bold ${page === query.page ? "bg-accent text-white" : "text-foreground/80 hover:bg-brand-soft"}`}
          >
            {page}
          </Link>
        ))}
        <Link
          href={distHref(view, query, { page: pageCount })}
          aria-label="마지막 페이지"
          className={`${pagerButton} text-muted hover:text-accent`}
        >
          »
        </Link>
      </nav>
    </section>
  );
}

export const rowClass = (selected: boolean) =>
  `relative cursor-pointer border-b border-line/70 transition-colors last:border-0 ${selected ? "bg-[#dcebf6]" : "hover:bg-[#f7f9fd]"}`;

export const linkClass =
  "font-medium text-foreground before:absolute before:inset-0";
