import Link from "@/shared/ui/Link";
import { RefreshIcon, SearchIcon } from "@/shared/ui/icons";
import { companiesHref } from "../query";
import type { CompanyListQuery } from "../types";

const fieldClass =
  "h-11 rounded-lg border border-line bg-white px-3 text-small font-normal outline-none transition focus:border-accent focus:shadow-[0_0_0_3px_rgb(36_130_197/0.12)]";

export function CompanyFilters({ query }: { query: CompanyListQuery }) {
  return (
    <form
      action="/companies"
      method="get"
      className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-2xl border border-line bg-white px-6 py-4 shadow-card"
    >
      {/* 상태 탭은 검색을 해도 유지한다. */}
      {query.status && (
        <input type="hidden" name="status" value={query.status} />
      )}
      <label className="flex items-center gap-3 text-body font-bold">
        기업명
        <input
          name="name"
          defaultValue={query.name}
          placeholder="기업명 입력"
          className={`${fieldClass} w-[200px]`}
        />
      </label>
      <label className="flex items-center gap-3 text-body font-bold">
        사업자등록번호
        <input
          name="bizNo"
          defaultValue={query.businessNumber}
          placeholder="예) 123-45-67890"
          className={`${fieldClass} w-[200px]`}
        />
      </label>
      <label className="flex items-center gap-3 text-body font-bold">
        담당자명
        <input
          name="manager"
          defaultValue={query.manager}
          placeholder="담당자명 입력"
          className={`${fieldClass} w-[200px]`}
        />
      </label>
      <div className="flex items-center gap-2 text-body font-bold">
        <span>접수일</span>
        <input
          type="date"
          name="from"
          defaultValue={query.from}
          aria-label="접수일 시작"
          className={fieldClass}
        />
        <span aria-hidden="true" className="text-muted">
          -
        </span>
        <input
          type="date"
          name="to"
          defaultValue={query.to}
          aria-label="접수일 종료"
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
          href={companiesHref({
            ...query,
            name: undefined,
            businessNumber: undefined,
            manager: undefined,
            from: undefined,
            to: undefined,
          })}
          className="flex h-11 items-center gap-2 rounded-lg border border-line px-5 text-body font-bold text-foreground/80 transition hover:border-accent hover:text-accent"
        >
          <RefreshIcon className="h-4 w-4" />
          초기화
        </Link>
      </div>
    </form>
  );
}
