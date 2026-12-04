import Link from "@/shared/ui/Link";
import { RefreshIcon, SearchIcon } from "@/shared/ui/icons";
import type { ReviewQuery } from "../query";
import {
  PROJECT_CATEGORIES,
  REVIEW_STAGES,
  REVIEW_STAGE_LABELS,
} from "../stage";

const fieldClass =
  "h-11 rounded-lg border border-line bg-white px-3 text-small font-normal outline-none transition focus:border-accent focus:shadow-[0_0_0_3px_rgb(36_130_197/0.12)]";

export function ReviewFilters({ query }: { query: ReviewQuery }) {
  return (
    <form
      action="/applications"
      method="get"
      className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-2xl border border-line bg-white px-6 py-4 shadow-card"
    >
      <label className="flex items-center gap-3 text-body font-bold">
        사업명
        <input
          name="title"
          defaultValue={query.title}
          placeholder="사업명 입력"
          className={`${fieldClass} w-[190px]`}
        />
      </label>
      <label className="flex items-center gap-3 text-body font-bold">
        기업명
        <input
          name="company"
          defaultValue={query.company}
          placeholder="기업명 입력"
          className={`${fieldClass} w-[190px]`}
        />
      </label>
      <label className="flex items-center gap-3 text-body font-bold">
        사업유형
        <select
          name="category"
          defaultValue={query.category ?? ""}
          className={`${fieldClass} w-[150px]`}
        >
          <option value="">전체</option>
          {PROJECT_CATEGORIES.map((category) => (
            <option key={category} value={category}>
              {category}
            </option>
          ))}
        </select>
      </label>
      <label className="flex items-center gap-3 text-body font-bold">
        상태
        <select
          name="stage"
          defaultValue={query.stage ?? ""}
          className={`${fieldClass} w-[130px]`}
        >
          <option value="">전체</option>
          {REVIEW_STAGES.map((stage) => (
            <option key={stage} value={stage}>
              {REVIEW_STAGE_LABELS[stage]}
            </option>
          ))}
        </select>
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
          ~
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
          href="/applications"
          className="flex h-11 items-center gap-2 rounded-lg border border-line px-5 text-body font-bold text-foreground/80 transition hover:border-accent hover:text-accent"
        >
          <RefreshIcon className="h-4 w-4" />
          초기화
        </Link>
      </div>
    </form>
  );
}
