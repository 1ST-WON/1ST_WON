import { asyncView } from "@/shared/ui/asyncView";
import { read } from "@/shared/api/portal";
import Link from "@/shared/ui/Link";
import { formatKstDateTime } from "@/shared/lib/datetime";
import { formatUnits, formatWon } from "@/shared/lib/money";
import { ActionBar, type ActionItem } from "@/shared/ui/ActionBar";
import { PageHeader } from "@/shared/ui/PageHeader";
import { CheckList } from "@/features/trade-settlement/components/ui";
import { executePayoutAction, retryPayoutAction } from "../actions";
import { payChecks, type RoundRow } from "../store";
import { distHref, parseDistQuery, type DistView } from "../tabs";
import {
  PAYOUT_STATUS_LABELS,
  ROUND_STATUS_LABELS,
  type DistQuery,
} from "../types";
import {
  DistFilters,
  DistTabs,
  InfoRows,
  ListShell,
  RoundStatusText,
  Timeline,
  linkClass,
  panel,
  rowClass,
} from "./common";
import { RoundItems, type ItemRow } from "./RoundItems";

type RawSearchParams = Record<string, string | string[] | undefined>;

const won = (value: bigint | string) => formatWon(value.toString());

function RoundTable({
  view,
  items,
  totalCount,
  query,
  selectedId,
}: {
  view: "payout" | "settlement";
  items: RoundRow[];
  totalCount: number;
  query: DistQuery;
  selectedId?: string;
}) {
  const payout = view === "payout";
  const th = "px-2 py-3 font-medium";
  return (
    <ListShell
      view={view}
      title={payout ? "분배금 지급 목록" : "이익분배 정산 목록"}
      totalCount={totalCount}
      query={query}
      empty="확정된 이익 분배가 없습니다. 사업 실적 및 분배금 산정에서 이익 분배를 확정하면 이곳에 나타납니다."
    >
      <table className="w-full min-w-[1080px] text-small">
        <thead>
          <tr className="bg-[#f1f4f9] text-muted">
            <th scope="col" className="px-4 py-3 text-left font-medium">
              분배번호
            </th>
            <th scope="col" className={`${th} text-left`}>
              상품명
            </th>
            <th scope="col" className={`${th} text-left`}>
              기업명
            </th>
            <th scope="col" className={`${th} text-center`}>
              기준일
            </th>
            <th scope="col" className={`${th} text-right`}>
              {payout ? "지급 대상" : "대상 권리자"}
            </th>
            <th scope="col" className={`${th} text-right`}>
              {payout ? "지급 예정액" : "총 분배 예정액"}
            </th>
            <th scope="col" className={`${th} text-right`}>
              지급 완료액
            </th>
            <th scope="col" className={`${th} text-right`}>
              미완료액
            </th>
            <th scope="col" className="px-4 py-3 text-left font-medium">
              {payout ? "지급상태" : "정산상태"}
            </th>
          </tr>
        </thead>
        <tbody>
          {items.map((row) => {
            const selected = row.round.id === selectedId;
            const started = row.status !== "NONE";
            return (
              <tr key={row.round.id} className={rowClass(selected)}>
                <td className="whitespace-nowrap px-4 py-3.5 tabular-nums">
                  <Link
                    href={`${distHref(view, query, { id: row.round.id })}#detail`}
                    aria-current={selected ? "true" : undefined}
                    className={linkClass}
                  >
                    {row.round.id}
                  </Link>
                </td>
                <td className="px-2 py-3.5 font-bold">{row.listingName}</td>
                <td className="px-2 py-3.5">{row.application.company.name}</td>
                <td className="whitespace-nowrap px-2 py-3.5 text-center tabular-nums">
                  {row.round.baseDate}
                </td>
                <td className="whitespace-nowrap px-2 py-3.5 text-right tabular-nums">
                  {payout ? row.payeeCount : row.round.items.length}명
                </td>
                <td className="whitespace-nowrap px-2 py-3.5 text-right tabular-nums">
                  {won(row.round.investorTotalWon)}
                </td>
                <td className="whitespace-nowrap px-2 py-3.5 text-right tabular-nums">
                  {started ? won(row.paidWon) : "-"}
                </td>
                <td className="whitespace-nowrap px-2 py-3.5 text-right tabular-nums">
                  {started ? won(row.unpaidWon) : "-"}
                </td>
                <td className="px-4 py-3.5">
                  <RoundStatusText
                    status={row.roundStatus}
                    progress={row.status}
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </ListShell>
  );
}

function itemRows(row: RoundRow, withPayStatus: boolean): ItemRow[] {
  if (!withPayStatus || !row.payout) {
    return row.round.items.map((item) => ({
      accountNo: item.accountNo,
      investorName: item.investorName,
      units: item.units,
      amountWon: item.amountWon,
    }));
  }
  return row.payout.items.map((item) => ({
    accountNo: item.accountNo,
    investorName: item.investorName,
    amountWon: item.amountWon,
    status: item.status,
    attempts: item.attempts,
    at: item.paidAt,
    note:
      item.status === "FAILED"
        ? item.failReason
        : item.ref
          ? `${item.ref}`
          : undefined,
  }));
}

function payoutActions(row: RoundRow): ActionItem[] {
  const { payout } = row;
  const id = row.round.id;
  if (!payout) return [];
  const hasFailed = payout.items.some((item) => item.status === "FAILED");
  const hasPending = payout.items.some((item) => item.status === "PENDING");
  const zero = payout.items.length === 0;
  const done = row.status === "DONE";
  const unmet = payChecks(row).filter((check) => !check.ok);
  const items: ActionItem[] = [];
  if (hasFailed) {
    items.push({
      key: "retry",
      label: "실패 건 재시도",
      tone: "outline",
      dialog: {
        title: "실패 건을 재시도할까요?",
        body: "먼저 원 처리 결과를 확인해 이체 이력이 없는 건만 다시 지급합니다. 이미 성공한 건은 다시 지급하지 않습니다.",
        confirm: "재시도",
      },
      run: retryPayoutAction.bind(null, id),
    });
  }
  if (!done && (hasPending || zero)) {
    items.push({
      key: "execute",
      label: zero ? "분배 완료 처리" : "지급 실행",
      enabled: unmet.length === 0,
      hint: unmet.map((check) => `${check.label}: ${check.detail}`).join(" / "),
      dialog: zero
        ? {
            title: "이익 분배를 완료 처리할까요?",
            body: "분배금이 모두 0원이라 현금 지급 없이 분배를 완료합니다. 별도의 원금 상환이나 지급 요청은 만들지 않습니다.",
            confirm: "완료 처리",
          }
        : {
            title: "분배금을 지급할까요?",
            body: "분배금이 0원이 아닌 계좌에 모의 이체합니다. 이미 성공한 건은 다시 지급하지 않습니다.",
            confirm: "지급 실행",
          },
      run: executePayoutAction.bind(null, id),
    });
  }
  return items;
}

function PayoutDetail({ row }: { row: RoundRow }) {
  const { round, payout, listingName } = row;
  const checks = payChecks(row);
  return (
    <section
      aria-label="분배금 지급 상세"
      className="rounded-2xl border border-line bg-white px-6 py-5 shadow-card"
    >
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <h2 className="text-title-lg font-bold">분배금 지급 상세</h2>
          <span className="text-small tabular-nums text-muted">
            {round.id} · {listingName}
          </span>
          <RoundStatusText status={row.roundStatus} progress={row.status} />
        </div>
        <ActionBar items={payoutActions(row)} subject={round.id} />
      </header>

      <div className="mt-5 grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
        <div className="flex flex-col gap-4">
          <section aria-label="지급 요청" className={panel}>
            <h3 className="text-lead font-bold">지급 요청</h3>
            <div className="mt-3">
              <InfoRows
                rows={[
                  ["분배번호", round.id],
                  ["기준일", round.baseDate],
                  [
                    "요청일시",
                    payout ? formatKstDateTime(payout.requestedAt) : "-",
                  ],
                  ["요청", payout ? payout.requestedBy : "요청 전"],
                  ["확인된 지급 재원", payout ? won(payout.fundedWon) : "-"],
                  ["지급 대상", `${row.payeeCount}명 (0원 계좌 제외)`],
                  ["지급 예정액", won(round.investorTotalWon)],
                  ["지급 완료액", payout ? won(row.paidWon) : "-"],
                  ["미완료액", payout ? won(row.unpaidWon) : "-"],
                  ["이익 분배 상태", ROUND_STATUS_LABELS[row.roundStatus]],
                  ["지급 현황", PAYOUT_STATUS_LABELS[row.status]],
                ]}
              />
            </div>
          </section>
          <section aria-label="지급 전 확인" className={panel}>
            <h3 className="text-lead font-bold">지급 전 확인</h3>
            <div className="mt-3">
              <CheckList checks={checks} />
            </div>
          </section>
        </div>

        <div className="flex flex-col gap-4">
          <section aria-label="계좌별 지급 결과" className={panel}>
            <h3 className="text-lead font-bold">
              계좌별 지급 결과{" "}
              <span className="text-small font-normal text-muted">
                {payout ? `${payout.items.length}명` : "요청 전"}
              </span>
            </h3>
            <div className="mt-3">
              <RoundItems
                rows={itemRows(row, true)}
                emptyText={
                  payout
                    ? "분배금이 0원이라 현금 지급 대상이 없습니다."
                    : "지급 요청이 접수되면 계좌별 결과가 표시됩니다."
                }
              />
            </div>
          </section>
          {payout && (
            <section aria-label="처리 이력" className={panel}>
              <h3 className="text-lead font-bold">처리 이력</h3>
              <div className="mt-3">
                <Timeline entries={payout.history} />
              </div>
            </section>
          )}
        </div>
      </div>
    </section>
  );
}

function SettlementDetail({ row }: { row: RoundRow }) {
  const { round, payout, listingName } = row;
  const started = Boolean(payout);
  const paidSum = (payout?.items ?? [])
    .filter((item) => item.status === "PAID")
    .reduce((sum, item) => sum + BigInt(item.amountWon), BigInt(0));
  const planned = BigInt(round.investorTotalWon);
  const checks = started
    ? [
        {
          id: "paid",
          label: "계좌별 완료 합 = 완료 합계",
          ok: paidSum === row.paidWon,
          detail: `${won(paidSum)} = ${won(row.paidWon)}`,
        },
        {
          id: "total",
          label: "완료 + 미완료 = 확정 분배금",
          ok: row.paidWon + row.unpaidWon === planned,
          detail: `${won(row.paidWon)} + ${won(row.unpaidWon)} = ${won(planned)}`,
        },
        {
          id: "payees",
          label: "대상자 수 일치",
          ok: row.payeeCount === (payout?.items.length ?? 0),
          detail: `지급 대상 ${row.payeeCount}명 / 지급 요청 ${payout?.items.length ?? 0}명`,
        },
      ]
    : undefined;

  return (
    <section
      aria-label="이익분배 정산 상세"
      className="rounded-2xl border border-line bg-white px-6 py-5 shadow-card"
    >
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <h2 className="text-title-lg font-bold">이익분배 정산 상세</h2>
          <span className="text-small tabular-nums text-muted">
            {round.id} · {listingName}
          </span>
          <RoundStatusText status={row.roundStatus} progress={row.status} />
        </div>
      </header>

      <div className="mt-5 grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
        <div className="flex flex-col gap-4">
          <section aria-label="정산 요약" className={panel}>
            <h3 className="text-lead font-bold">정산 요약</h3>
            <div className="mt-3">
              <InfoRows
                rows={[
                  ["기준일", round.baseDate],
                  [
                    "기준 시각",
                    `${formatKstDateTime(round.baseAt)} (${round.timezone})`,
                  ],
                  [
                    "확정 대상 권리자",
                    `${round.items.length}명 · ${formatUnits(round.totalUnits)}`,
                  ],
                  ["확정 분배 재원", won(round.fundsWon)],
                  ["총 분배 예정액", won(round.investorTotalWon)],
                  ["지급 완료 금액", started ? won(row.paidWon) : "지급 전"],
                  [
                    "지급 미완료 금액",
                    started ? won(row.unpaidWon) : "지급 전",
                  ],
                  ["기업 몫", won(round.companyWon)],
                ]}
              />
            </div>
          </section>
          {checks && (
            <section aria-label="정합성 확인" className={panel}>
              <h3 className="text-lead font-bold">정합성 확인</h3>
              <div className="mt-3">
                <CheckList checks={checks} />
              </div>
            </section>
          )}
        </div>

        <section aria-label="계좌별 내역" className={panel}>
          <h3 className="text-lead font-bold">
            {started ? "계좌별 지급 결과" : "계좌별 분배 예정액"}{" "}
            <span className="text-small font-normal text-muted">
              {started ? (payout?.items.length ?? 0) : round.items.length}명
            </span>
          </h3>
          <div className="mt-3">
            <RoundItems
              rows={itemRows(row, started)}
              emptyText="분배금이 0원이라 현금 지급 대상이 없습니다."
            />
          </div>
        </section>
      </div>
    </section>
  );
}

export const RoundWorkspace = asyncView(async function RoundWorkspace({
  view,
  searchParams,
}: {
  view: Extract<DistView, "payout" | "settlement">;
  searchParams: Promise<RawSearchParams>;
}) {
  const { query, selectedId } = parseDistQuery(view, await searchParams);
  const { items, totalCount } = await read<
    typeof import("../store").searchRounds
  >("features/distribution/store/searchRounds", query, view);
  const counts = await read<typeof import("../store").countRounds>(
    "features/distribution/store/countRounds",
    query,
    view,
  );
  const detail =
    (selectedId
      ? await read<typeof import("../store").getRoundRow>(
          "features/distribution/store/getRoundRow",
          selectedId,
        )
      : null) ??
    items[0] ??
    null;
  const title = view === "payout" ? "분배금 지급 관리" : "이익분배 정산 내역";

  return (
    <>
      <PageHeader
        breadcrumbs={[
          { label: "홈", href: "/" },
          { label: "권리·사업관리" },
          { label: title },
        ]}
        title={title}
      />
      <DistTabs view={view} counts={counts} query={query} />
      <DistFilters view={view} query={query} dateLabel="분배 확정일" />
      <RoundTable
        view={view}
        items={items}
        totalCount={totalCount}
        query={query}
        selectedId={detail?.round.id}
      />
      <div id="detail" aria-hidden className="-mt-5 h-0 scroll-mt-20" />
      {detail ? (
        view === "payout" ? (
          <PayoutDetail row={detail} />
        ) : (
          <SettlementDetail row={detail} />
        )
      ) : (
        <section className="flex min-h-[200px] items-center justify-center rounded-2xl border border-line bg-white text-body text-muted shadow-card">
          목록에서 분배를 선택하면 상세가 표시됩니다.
        </section>
      )}
    </>
  );
});
