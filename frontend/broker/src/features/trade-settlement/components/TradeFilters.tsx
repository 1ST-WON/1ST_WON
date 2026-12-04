import Link from "@/shared/ui/Link";
import { RefreshIcon, SearchIcon } from "@/shared/ui/icons";
import { PAGE_PATH, type Variant } from "../tabs";
import type { TradeQuery } from "../types";

const fieldClass =
  "h-11 rounded-lg border border-line bg-white px-3 text-small font-normal outline-none transition focus:border-accent focus:shadow-[0_0_0_3px_rgb(36_130_197/0.12)]";

export function TradeFilters({
  variant,
  query,
}: {
  variant: Variant;
  query: TradeQuery;
}) {
  const path = PAGE_PATH[variant];
  return (
    <form
      action={path}
      method="get"
      className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-2xl border border-line bg-white px-6 py-4 shadow-card"
    >
      {query.tab && <input type="hidden" name="tab" value={query.tab} />}
      <label className="flex items-center gap-3 text-body font-bold">
        체결ID
        <input
          name="no"
          defaultValue={query.tradeId}
          placeholder="체결ID 입력"
          className={`${fieldClass} w-[150px]`}
        />
      </label>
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
        상품명
        <input
          name="title"
          defaultValue={query.title}
          placeholder="상품명 입력"
          className={`${fieldClass} w-[150px]`}
        />
      </label>
      <div className="flex items-center gap-2 text-body font-bold">
        <span>체결일</span>
        <input
          type="date"
          name="from"
          defaultValue={query.from}
          aria-label="체결일 시작"
          className={fieldClass}
        />
        <span aria-hidden="true" className="text-muted">
          ~
        </span>
        <input
          type="date"
          name="to"
          defaultValue={query.to}
          aria-label="체결일 종료"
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
