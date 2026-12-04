import Link from "@/shared/ui/Link";
import { RefreshIcon, SearchIcon } from "@/shared/ui/icons";
import {
  CONTRACT_STATUSES,
  CONTRACT_STATUS_LABELS,
  CONTRACT_TYPES,
  type ContractQuery,
} from "../types";

const fieldClass =
  "h-11 rounded-lg border border-line bg-white px-3 text-small font-normal outline-none transition focus:border-accent focus:shadow-[0_0_0_3px_rgb(36_130_197/0.12)]";

export function ContractFilters({ query }: { query: ContractQuery }) {
  return (
    <form
      action="/contracts"
      method="get"
      className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-2xl border border-line bg-white px-6 py-4 shadow-card"
    >
      <label className="flex items-center gap-3 text-body font-bold">
        사업명
        <input
          name="title"
          defaultValue={query.title}
          placeholder="사업명 입력"
          className={`${fieldClass} w-[180px]`}
        />
      </label>
      <label className="flex items-center gap-3 text-body font-bold">
        기업명
        <input
          name="company"
          defaultValue={query.company}
          placeholder="기업명 입력"
          className={`${fieldClass} w-[180px]`}
        />
      </label>
      <label className="flex items-center gap-3 text-body font-bold">
        계약 상태
        <select
          name="status"
          defaultValue={query.status ?? ""}
          className={`${fieldClass} w-[150px]`}
        >
          <option value="">전체</option>
          {CONTRACT_STATUSES.map((status) => (
            <option key={status} value={status}>
              {CONTRACT_STATUS_LABELS[status]}
            </option>
          ))}
        </select>
      </label>
      <label className="flex items-center gap-3 text-body font-bold">
        계약 유형
        <select
          name="type"
          defaultValue={query.type ?? ""}
          className={`${fieldClass} w-[170px]`}
        >
          <option value="">전체</option>
          {CONTRACT_TYPES.map((type) => (
            <option key={type} value={type}>
              {type}
            </option>
          ))}
        </select>
      </label>
      <div className="flex items-center gap-2 text-body font-bold">
        <span>계약일</span>
        <input
          type="date"
          name="from"
          defaultValue={query.from}
          aria-label="계약일 시작"
          className={fieldClass}
        />
        <span aria-hidden="true" className="text-muted">
          ~
        </span>
        <input
          type="date"
          name="to"
          defaultValue={query.to}
          aria-label="계약일 종료"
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
          href="/contracts"
          className="flex h-11 items-center gap-2 rounded-lg border border-line px-5 text-body font-bold text-foreground/80 transition hover:border-accent hover:text-accent"
        >
          <RefreshIcon className="h-4 w-4" />
          초기화
        </Link>
      </div>
    </form>
  );
}
