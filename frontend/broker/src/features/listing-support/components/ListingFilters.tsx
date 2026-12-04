import Link from "@/shared/ui/Link";
import { RefreshIcon, SearchIcon } from "@/shared/ui/icons";
import {
  EXCHANGES,
  LISTING_STATUSES,
  LISTING_STATUS_LABELS,
  type ListingQuery,
} from "../types";

const fieldClass =
  "h-11 rounded-lg border border-line bg-white px-3 text-small font-normal outline-none transition focus:border-accent focus:shadow-[0_0_0_3px_rgb(36_130_197/0.12)]";

export function ListingFilters({ query }: { query: ListingQuery }) {
  return (
    <form
      action="/listings"
      method="get"
      className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-2xl border border-line bg-white px-6 py-4 shadow-card"
    >
      <label className="flex items-center gap-3 text-body font-bold">
        종목코드
        <input
          name="code"
          defaultValue={query.code}
          placeholder="종목코드 입력"
          className={`${fieldClass} w-[140px]`}
        />
      </label>
      <label className="flex items-center gap-3 text-body font-bold">
        종목명
        <input
          name="name"
          defaultValue={query.name}
          placeholder="종목명 입력"
          className={`${fieldClass} w-[150px]`}
        />
      </label>
      <label className="flex items-center gap-3 text-body font-bold">
        기업명
        <input
          name="company"
          defaultValue={query.company}
          placeholder="기업명 입력"
          className={`${fieldClass} w-[140px]`}
        />
      </label>
      <label className="flex items-center gap-3 text-body font-bold">
        거래상태
        <select
          name="status"
          defaultValue={query.status ?? ""}
          className={`${fieldClass} w-[150px]`}
        >
          <option value="">전체</option>
          {LISTING_STATUSES.map((status) => (
            <option key={status} value={status}>
              {LISTING_STATUS_LABELS[status]}
            </option>
          ))}
        </select>
      </label>
      <label className="flex items-center gap-3 text-body font-bold">
        거래소구분
        <select
          name="exchange"
          defaultValue={query.exchange ?? ""}
          className={`${fieldClass} w-[130px]`}
        >
          <option value="">전체</option>
          {EXCHANGES.map((exchange) => (
            <option key={exchange} value={exchange}>
              {exchange}
            </option>
          ))}
        </select>
      </label>
      <div className="flex items-center gap-2 text-body font-bold">
        <span>등록일</span>
        <input
          type="date"
          name="from"
          defaultValue={query.from}
          aria-label="등록일 시작"
          className={fieldClass}
        />
        <span aria-hidden="true" className="text-muted">
          ~
        </span>
        <input
          type="date"
          name="to"
          defaultValue={query.to}
          aria-label="등록일 종료"
          className={fieldClass}
        />
      </div>
      <div className="ml-auto flex gap-2">
        <button
          type="submit"
          className="flex h-11 items-center gap-2 rounded-lg bg-navy px-6 text-body font-bold text-white transition hover:brightness-110"
        >
          <SearchIcon className="h-4 w-4" />
          조회
        </button>
        <Link
          href="/listings"
          className="flex h-11 items-center gap-2 rounded-lg border border-line px-5 text-body font-bold text-foreground/80 transition hover:border-accent hover:text-accent"
        >
          <RefreshIcon className="h-4 w-4" />
          초기화
        </Link>
      </div>
    </form>
  );
}
