import Link from "@/shared/ui/Link";
import { RefreshIcon, SearchIcon } from "@/shared/ui/icons";
import {
  ORDER_STATUSES,
  ORDER_STATUS_LABELS,
  SIDES,
  SIDE_LABELS,
  type OrderQuery,
} from "../types";

const fieldClass =
  "h-11 rounded-lg border border-line bg-white px-3 text-small font-normal outline-none transition focus:border-accent focus:shadow-[0_0_0_3px_rgb(36_130_197/0.12)]";

export function OrderFilters({ query }: { query: OrderQuery }) {
  return (
    <form
      action="/orders"
      method="get"
      className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-2xl border border-line bg-white px-6 py-4 shadow-card"
    >
      <label className="flex items-center gap-3 text-body font-bold">
        주문번호
        <input
          name="no"
          defaultValue={query.orderNo}
          placeholder="주문번호 입력"
          className={`${fieldClass} w-[140px]`}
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
      <label className="flex items-center gap-3 text-body font-bold">
        주문구분
        <select
          name="side"
          defaultValue={query.side ?? ""}
          className={`${fieldClass} w-[110px]`}
        >
          <option value="">전체</option>
          {SIDES.map((side) => (
            <option key={side} value={side}>
              {SIDE_LABELS[side]}
            </option>
          ))}
        </select>
      </label>
      <label className="flex items-center gap-3 text-body font-bold">
        체결상태
        <select
          name="status"
          defaultValue={query.status ?? ""}
          className={`${fieldClass} w-[120px]`}
        >
          <option value="">전체</option>
          {ORDER_STATUSES.map((status) => (
            <option key={status} value={status}>
              {ORDER_STATUS_LABELS[status]}
            </option>
          ))}
        </select>
      </label>
      <div className="flex items-center gap-2 text-body font-bold">
        <span>주문일</span>
        <input
          type="date"
          name="from"
          defaultValue={query.from}
          aria-label="주문일 시작"
          className={fieldClass}
        />
        <span aria-hidden="true" className="text-muted">
          ~
        </span>
        <input
          type="date"
          name="to"
          defaultValue={query.to}
          aria-label="주문일 종료"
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
          href="/orders"
          className="flex h-11 items-center gap-2 rounded-lg border border-line px-5 text-body font-bold text-foreground/80 transition hover:border-accent hover:text-accent"
        >
          <RefreshIcon className="h-4 w-4" />
          초기화
        </Link>
      </div>
    </form>
  );
}
