import Link from "@/shared/ui/Link";
import { RefreshIcon, SearchIcon } from "@/shared/ui/icons";
import {
  PUBLISH_LABELS,
  STAGES,
  SUBSCRIPTION_LABELS,
  type PublishQuery,
} from "../types";

const fieldClass =
  "h-11 rounded-lg border border-line bg-white px-3 text-small font-normal outline-none transition focus:border-accent focus:shadow-[0_0_0_3px_rgb(36_130_197/0.12)]";

export function PublishFilters({ query }: { query: PublishQuery }) {
  return (
    <form
      action="/offerings"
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
        공개 상태
        <select
          name="publish"
          defaultValue={query.publish ?? ""}
          className={`${fieldClass} w-[120px]`}
        >
          <option value="">전체</option>
          {STAGES.map((stage) => (
            <option key={stage} value={stage}>
              {PUBLISH_LABELS[stage]}
            </option>
          ))}
        </select>
      </label>
      <label className="flex items-center gap-3 text-body font-bold">
        청약 상태
        <select
          name="sub"
          defaultValue={query.subscription ?? ""}
          className={`${fieldClass} w-[120px]`}
        >
          <option value="">전체</option>
          {STAGES.filter((stage) => SUBSCRIPTION_LABELS[stage]).map((stage) => (
            <option key={stage} value={stage}>
              {SUBSCRIPTION_LABELS[stage]}
            </option>
          ))}
        </select>
      </label>
      <div className="flex items-center gap-2 text-body font-bold">
        <span>공개일</span>
        <input
          type="date"
          name="from"
          defaultValue={query.from}
          aria-label="공개일 시작"
          className={fieldClass}
        />
        <span aria-hidden="true" className="text-muted">
          ~
        </span>
        <input
          type="date"
          name="to"
          defaultValue={query.to}
          aria-label="공개일 종료"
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
          href="/offerings"
          className="flex h-11 items-center gap-2 rounded-lg border border-line px-5 text-body font-bold text-foreground/80 transition hover:border-accent hover:text-accent"
        >
          <RefreshIcon className="h-4 w-4" />
          초기화
        </Link>
      </div>
    </form>
  );
}
