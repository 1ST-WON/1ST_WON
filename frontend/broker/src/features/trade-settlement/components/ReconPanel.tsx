import { asyncView } from "@/shared/ui/asyncView";
import { read } from "@/shared/api/portal";
import Link from "@/shared/ui/Link";
import { RefreshIcon, SearchIcon } from "@/shared/ui/icons";
import { formatKstDateTime } from "@/shared/lib/datetime";
import { formatUnits, formatWon } from "@/shared/lib/money";

import { RECON_VERDICT_LABELS, type ReconVerdict } from "../types";
import { StatusText, type StatusTone } from "@/shared/ui/StatusText";
import { ReconButton } from "./ReconButton";

type RawSearchParams = Record<string, string | string[] | undefined>;

const BASE = "/rights-transfers";
const PAGE_SIZE = 5;

const verdictTone: Record<ReconVerdict, StatusTone> = {
  MATCHED: "done",
  EXPLAINED: "caution",
  UNEXPLAINED: "fail",
};

function Verdict({ verdict }: { verdict: ReconVerdict }) {
  return (
    <StatusText tone={verdictTone[verdict]}>
      {RECON_VERDICT_LABELS[verdict]}
    </StatusText>
  );
}

const signed = (value: string) => {
  const n = BigInt(value);
  return n === BigInt(0)
    ? "0좌"
    : `${n > BigInt(0) ? "+" : "−"}${formatUnits((n < BigInt(0) ? -n : n).toString())}`;
};

const fieldClass =
  "h-11 rounded-lg border border-line bg-white px-3 text-small font-normal outline-none transition focus:border-accent focus:shadow-[0_0_0_3px_rgb(36_130_197/0.12)]";
const pagerButton =
  "flex h-9 min-w-9 items-center justify-center rounded-lg px-2 text-body tabular-nums transition-colors";

function single(value: string | string[] | undefined): string | undefined {
  const first = Array.isArray(value) ? value[0] : value;
  const trimmed = first?.trim();
  return trimmed === "" ? undefined : trimmed;
}

interface ReconQuery {
  code?: string;
  title?: string;
  page: number;
}

function reconHref(
  query: ReconQuery,
  overrides: Partial<ReconQuery> & { id?: string } = {},
): string {
  const next = { ...query, ...overrides };
  const params = new URLSearchParams({ view: "recon" });
  if (next.code) params.set("code", next.code);
  if (next.title) params.set("title", next.title);
  if (next.page > 1) params.set("page", String(next.page));
  if (overrides.id) params.set("id", overrides.id);
  return `${BASE}?${params.toString()}`;
}

function includes(haystack: string, needle?: string) {
  const text = needle?.trim().toLowerCase();
  return !text || haystack.toLowerCase().includes(text);
}

/** 종목 하나의 거래 대사 결과: 같은 기준에서 온체인 잔고 = 확정 계좌부 + 확정된 DB 미반영 순증감인지 계좌별로 확인한다. */
const ReconDetail = asyncView(async function ReconDetail({
  code,
  name,
  tradeCount,
}: {
  code: string;
  name: string;
  tradeCount: number;
}) {
  const runs = await read<typeof import("../store").reconRuns>(
    "features/trade-settlement/store/reconRuns",
    code,
  );
  const latest = runs[0];
  // 아직 기록이 없으면 지금 기준 미리보기를 보여 준다.
  const view = latest ?? {
    ...(await read<typeof import("../store").computeRecon>(
      "features/trade-settlement/store/computeRecon",
      code,
    )),
    id: "미실행",
    at: "",
    by: "",
  };

  return (
    <section
      aria-label="거래 대사 상세"
      className="rounded-2xl border border-line bg-white px-6 py-5 shadow-card"
    >
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <h2 className="text-title-lg font-bold">거래 대사 상세</h2>
          <span className="text-small text-muted">
            {name} ({code}) · 체결 {tradeCount}건
          </span>
          <Verdict verdict={view.verdict} />
        </div>
        <ReconButton listingCode={code} />
      </header>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          ["대사 기록", latest ? view.id : "아직 실행 전"],
          [
            "실행",
            latest
              ? `${formatKstDateTime(view.at)} · ${view.by}`
              : "현재 값 미리보기",
          ],
          [
            "기준 블록",
            view.blockNumber > 0
              ? `#${view.blockNumber.toLocaleString("ko-KR")}`
              : "-",
          ],
          [
            "온체인 총량 / 발행",
            `${formatUnits(view.totalOnchain)} / ${formatUnits(view.issuedUnits)}`,
          ],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl bg-[#f4f6fa] px-4 py-3">
            <p className="text-caption text-muted">{label}</p>
            <p className="mt-0.5 break-words text-small font-bold tabular-nums">
              {value}
            </p>
          </div>
        ))}
      </div>

      <div className="mt-4 max-h-[420px] overflow-auto">
        <table className="w-full min-w-[860px] text-small">
          <thead className="sticky top-0">
            <tr className="bg-[#f1f4f9] text-muted">
              <th scope="col" className="px-4 py-3 text-left font-medium">
                계좌
              </th>
              <th scope="col" className="px-2 py-3 text-left font-medium">
                투자자
              </th>
              <th scope="col" className="px-2 py-3 text-right font-medium">
                온체인 잔고
              </th>
              <th scope="col" className="px-2 py-3 text-right font-medium">
                확정 계좌부
              </th>
              <th scope="col" className="px-2 py-3 text-right font-medium">
                DB 미반영 순증감
              </th>
              <th scope="col" className="px-2 py-3 text-right font-medium">
                차이
              </th>
              <th scope="col" className="px-4 py-3 text-left font-medium">
                판정
              </th>
              <th scope="col" className="px-4 py-3 text-left font-medium">
                미반영 체결
              </th>
            </tr>
          </thead>
          <tbody>
            {view.rows.map((row) => (
              <tr
                key={row.accountNo}
                className="border-b border-line/70 last:border-0"
              >
                <td className="whitespace-nowrap px-4 py-3 tabular-nums">
                  {row.accountNo}
                </td>
                <td className="px-2 py-3 font-bold">{row.investorName}</td>
                <td className="whitespace-nowrap px-2 py-3 text-right tabular-nums">
                  {formatUnits(row.onchainUnits)}
                </td>
                <td className="whitespace-nowrap px-2 py-3 text-right tabular-nums">
                  {formatUnits(row.ledgerUnits)}
                </td>
                <td className="whitespace-nowrap px-2 py-3 text-right tabular-nums">
                  {signed(row.pendingNet)}
                </td>
                <td
                  className={`whitespace-nowrap px-2 py-3 text-right font-bold tabular-nums ${row.difference === "0" ? "" : "text-up"}`}
                >
                  {signed(row.difference)}
                </td>
                <td className="px-4 py-3">
                  <Verdict verdict={row.verdict} />
                </td>
                <td className="px-4 py-3 text-caption tabular-nums text-muted">
                  {row.pendingTrades.length > 0
                    ? row.pendingTrades.join(", ")
                    : "-"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="mt-4 grid gap-2 text-small sm:grid-cols-2">
        <li className="rounded-lg bg-[#f4f6fa] px-4 py-2.5">
          <span className="font-bold">원화 정산 차이</span>{" "}
          <span
            className={`tabular-nums ${view.cashDifference === "0" ? "text-emerald-600" : "text-up"}`}
          >
            {formatWon(view.cashDifference)}
          </span>
        </li>
      </ul>

      {runs.length > 1 && (
        <div className="mt-5">
          <h3 className="text-body font-bold">대사 기록</h3>
          <ul className="mt-2 divide-y divide-line/70 rounded-xl border border-line">
            {runs.map((run) => (
              <li
                key={run.id}
                className="flex flex-wrap items-center gap-x-6 gap-y-1 px-4 py-2.5 text-small"
              >
                <span className="font-bold tabular-nums">{run.id}</span>
                <span className="tabular-nums text-muted">
                  {formatKstDateTime(run.at)}
                </span>
                <span className="text-muted">{run.by}</span>
                <span className="ml-auto">
                  <Verdict verdict={run.verdict} />
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
});

/** 거래 대사 관리 탭: 대사 대상 종목 목록과 선택한 종목의 대사 상세 */
export const ReconWorkspace = asyncView(async function ReconWorkspace({
  raw,
}: {
  raw: RawSearchParams;
}) {
  const page = Number.parseInt(single(raw.page) ?? "1", 10);
  const query: ReconQuery = {
    code: single(raw.code),
    title: single(raw.title),
    page: Number.isInteger(page) && page > 0 ? page : 1,
  };
  const selectedId = single(raw.id);

  const targets = (
    await read<typeof import("../store").reconTargets>(
      "features/trade-settlement/store/reconTargets",
    )
  ).filter(
    (target) =>
      includes(target.code, query.code) && includes(target.name, query.title),
  );
  const pageCount = Math.max(1, Math.ceil(targets.length / PAGE_SIZE));
  const items = targets.slice(
    (query.page - 1) * PAGE_SIZE,
    query.page * PAGE_SIZE,
  );
  const results = await Promise.all(
    items.map(async (target) => {
      const [latest] = await read<typeof import("../store").reconRuns>(
        "features/trade-settlement/store/reconRuns",
        target.code,
      );
      const verdict =
        latest?.verdict ??
        (
          await read<typeof import("../store").computeRecon>(
            "features/trade-settlement/store/computeRecon",
            target.code,
          )
        ).verdict;
      return { latest, verdict };
    }),
  );
  const detail =
    targets.find((target) => target.code === selectedId) ?? items[0];
  const pages = Array.from({ length: pageCount }, (_, index) => index + 1);

  return (
    <>
      <form
        action={BASE}
        method="get"
        className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-2xl border border-line bg-white px-6 py-4 shadow-card"
      >
        <input type="hidden" name="view" value="recon" />
        <label className="flex items-center gap-3 text-body font-bold">
          종목코드
          <input
            name="code"
            defaultValue={query.code}
            placeholder="종목코드 입력"
            className={`${fieldClass} w-[150px]`}
          />
        </label>
        <label className="flex items-center gap-3 text-body font-bold">
          상품명
          <input
            name="title"
            defaultValue={query.title}
            placeholder="상품명 입력"
            className={`${fieldClass} w-[170px]`}
          />
        </label>
        <div className="ml-auto flex gap-2">
          <button
            type="submit"
            className="flex h-11 items-center gap-2 rounded-lg bg-navy px-6 text-body font-bold text-white transition hover:brightness-110"
          >
            <SearchIcon className="h-4 w-4" />
            검색
          </button>
          <Link
            href={`${BASE}?view=recon`}
            className="flex h-11 items-center gap-2 rounded-lg border border-line px-5 text-body font-bold text-foreground/80 transition hover:border-accent hover:text-accent"
          >
            <RefreshIcon className="h-4 w-4" />
            초기화
          </Link>
        </div>
      </form>

      <section
        aria-label="거래 대사 목록"
        className="rounded-2xl border border-line bg-white px-4 py-5 shadow-card"
      >
        <h2 className="flex items-baseline gap-3 px-3 text-title font-bold">
          거래 대사 목록
          <span className="text-small font-normal text-muted">
            총 {targets.length}건
          </span>
        </h2>
        {targets.length === 0 ? (
          <p className="py-20 text-center text-body text-muted">
            대사할 종목이 없습니다. 체결이 수신된 종목이 이곳에 나타납니다.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[860px] text-small">
              <thead>
                <tr className="bg-[#f1f4f9] text-muted">
                  <th scope="col" className="px-4 py-3 text-left font-medium">
                    종목코드
                  </th>
                  <th scope="col" className="px-2 py-3 text-left font-medium">
                    상품명
                  </th>
                  <th scope="col" className="px-2 py-3 text-right font-medium">
                    체결 건수
                  </th>
                  <th scope="col" className="px-2 py-3 text-left font-medium">
                    마지막 대사 기록
                  </th>
                  <th scope="col" className="px-4 py-3 text-left font-medium">
                    대사 판정
                  </th>
                  <th scope="col" className="px-4 py-3 text-center font-medium">
                    대사 일시
                  </th>
                </tr>
              </thead>
              <tbody>
                {items.map((target, index) => {
                  const selected = target.code === detail?.code;
                  const { latest, verdict } = results[index];
                  return (
                    <tr
                      key={target.code}
                      className={`relative cursor-pointer border-b border-line/70 transition-colors last:border-0 ${selected ? "bg-[#dcebf6]" : "hover:bg-[#f7f9fd]"}`}
                    >
                      <td className="whitespace-nowrap px-4 py-3.5 tabular-nums">
                        <Link
                          href={reconHref(query, { id: target.code })}
                          scroll={false}
                          aria-current={selected ? "true" : undefined}
                          className="font-medium text-foreground before:absolute before:inset-0"
                        >
                          {target.code}
                        </Link>
                      </td>
                      <td className="px-2 py-3.5 font-bold">{target.name}</td>
                      <td className="whitespace-nowrap px-2 py-3.5 text-right tabular-nums">
                        {target.tradeCount}건
                      </td>
                      <td className="whitespace-nowrap px-2 py-3.5 tabular-nums">
                        {latest ? latest.id : "-"}
                      </td>
                      <td className="px-4 py-3.5">
                        <Verdict verdict={verdict} />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-center tabular-nums">
                        {latest ? formatKstDateTime(latest.at) : "-"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <nav
          aria-label="페이지 이동"
          className="flex items-center justify-center gap-1 pt-5"
        >
          <Link
            href={reconHref(query, { page: 1 })}
            aria-label="첫 페이지"
            className={`${pagerButton} text-muted hover:text-accent`}
          >
            «
          </Link>
          {pages.map((value) => (
            <Link
              key={value}
              href={reconHref(query, { page: value })}
              aria-current={value === query.page ? "page" : undefined}
              className={`${pagerButton} font-bold ${value === query.page ? "bg-accent text-white" : "text-foreground/80 hover:bg-brand-soft"}`}
            >
              {value}
            </Link>
          ))}
          <Link
            href={reconHref(query, { page: pageCount })}
            aria-label="마지막 페이지"
            className={`${pagerButton} text-muted hover:text-accent`}
          >
            »
          </Link>
        </nav>
      </section>

      {detail ? (
        <ReconDetail
          code={detail.code}
          name={detail.name}
          tradeCount={detail.tradeCount}
        />
      ) : (
        <section className="flex min-h-[200px] items-center justify-center rounded-2xl border border-line bg-white text-body text-muted shadow-card">
          목록에서 종목을 선택하면 대사 상세가 표시됩니다.
        </section>
      )}
    </>
  );
});
