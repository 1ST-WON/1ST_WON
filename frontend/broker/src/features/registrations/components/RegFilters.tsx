import Link from "@/shared/ui/Link";
import { CONTRACT_TYPES } from "@/features/contracts/types";
import { RefreshIcon, SearchIcon } from "@/shared/ui/icons";
import { REG_STATUSES, REG_STATUS_LABELS, type RegQuery } from "../types";

const fieldClass =
  "h-11 rounded-lg border border-line bg-white px-3 text-small font-normal outline-none transition focus:border-accent focus:shadow-[0_0_0_3px_rgb(36_130_197/0.12)]";

export function RegFilters({ query }: { query: RegQuery }) {
  return (
    <form
      action="/registrations"
      method="get"
      className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-2xl border border-line bg-white px-6 py-4 shadow-card"
    >
      <label className="flex items-center gap-3 text-body font-bold">
        상품번호
        <input
          name="no"
          defaultValue={query.productNo}
          placeholder="상품번호 입력"
          className={`${fieldClass} w-[150px]`}
        />
      </label>
      <label className="flex items-center gap-3 text-body font-bold">
        상품명
        <input
          name="title"
          defaultValue={query.title}
          placeholder="상품명 입력"
          className={`${fieldClass} w-[150px]`}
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
      <label className="flex items-center gap-3 text-body font-bold">
        신고서 유형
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
      <label className="flex items-center gap-3 text-body font-bold">
        등록 상태
        <select
          name="status"
          defaultValue={query.status ?? ""}
          className={`${fieldClass} w-[130px]`}
        >
          <option value="">전체</option>
          {REG_STATUSES.map((status) => (
            <option key={status} value={status}>
              {REG_STATUS_LABELS[status]}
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
          검색
        </button>
        <Link
          href="/registrations"
          className="flex h-11 items-center gap-2 rounded-lg border border-line px-5 text-body font-bold text-foreground/80 transition hover:border-accent hover:text-accent"
        >
          <RefreshIcon className="h-4 w-4" />
          초기화
        </Link>
      </div>
    </form>
  );
}
