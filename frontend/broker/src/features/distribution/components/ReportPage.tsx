import { asyncView } from "@/shared/ui/asyncView";
import { read } from "@/shared/api/portal";
import Link from "@/shared/ui/Link";
import { formatKstDateTime } from "@/shared/lib/datetime";
import { formatUnits, formatWon } from "@/shared/lib/money";
import { ActionBar, type ActionItem } from "@/shared/ui/ActionBar";
import { PageHeader } from "@/shared/ui/PageHeader";
import {
  confirmReportAction,
  createRoundAction,
  rejectReportAction,
  startReviewAction,
} from "../actions";
import { type ReportRow } from "../store";
import { distHref, parseDistQuery } from "../tabs";
import { REPORT_STATUS_LABELS, REASON_MAX, type DistQuery } from "../types";
import {
  DistFilters,
  DistTabs,
  InfoRows,
  ListShell,
  ReportStatusText,
  Timeline,
  linkClass,
  panel,
  rowClass,
} from "./common";
import { RoundItems } from "./RoundItems";

type RawSearchParams = Record<string, string | string[] | undefined>;

function ReportTable({
  items,
  totalCount,
  query,
  selectedId,
}: {
  items: ReportRow[];
  totalCount: number;
  query: DistQuery;
  selectedId?: string;
}) {
  const th = "px-2 py-3 font-medium";
  return (
    <ListShell
      view="report"
      title="사업 실적 목록"
      totalCount={totalCount}
      query={query}
      empty="제출된 사업 실적이 없습니다. 발행인이 기업 웹에서 실적을 제출하면 이곳에 나타납니다."
    >
      <table className="w-full min-w-[1080px] text-small">
        <thead>
          <tr className="bg-[#f1f4f9] text-muted">
            <th scope="col" className="px-4 py-3 text-left font-medium">
              제출번호
            </th>
            <th scope="col" className={`${th} text-left`}>
              상품명
            </th>
            <th scope="col" className={`${th} text-left`}>
              기업명
            </th>
            <th scope="col" className={`${th} text-right`}>
              매출
            </th>
            <th scope="col" className={`${th} text-right`}>
              비용
            </th>
            <th scope="col" className={`${th} text-right`}>
              순이익
            </th>
            <th scope="col" className={`${th} text-center`}>
              버전
            </th>
            <th scope="col" className="px-4 py-3 text-left font-medium">
              상태
            </th>
            <th scope="col" className="px-4 py-3 text-center font-medium">
              제출일시
            </th>
          </tr>
        </thead>
        <tbody>
          {items.map(({ report, application, listingName, netProfitWon }) => {
            const selected = report.id === selectedId;
            return (
              <tr key={report.id} className={rowClass(selected)}>
                <td className="whitespace-nowrap px-4 py-3.5 tabular-nums">
                  <Link
                    href={distHref("report", query, { id: report.id })}
                    scroll={false}
                    aria-current={selected ? "true" : undefined}
                    className={linkClass}
                  >
                    {report.id}
                  </Link>
                </td>
                <td className="px-2 py-3.5 font-bold">{listingName}</td>
                <td className="px-2 py-3.5">{application.company.name}</td>
                <td className="whitespace-nowrap px-2 py-3.5 text-right tabular-nums">
                  {formatWon(report.revenueWon)}
                </td>
                <td className="whitespace-nowrap px-2 py-3.5 text-right tabular-nums">
                  {formatWon(report.costWon)}
                </td>
                <td
                  className={`whitespace-nowrap px-2 py-3.5 text-right tabular-nums ${netProfitWon < BigInt(0) ? "text-up" : ""}`}
                >
                  {formatWon(netProfitWon.toString())}
                </td>
                <td className="px-2 py-3.5 text-center tabular-nums">
                  v{report.version}
                </td>
                <td className="px-4 py-3.5">
                  <ReportStatusText status={report.status} />
                </td>
                <td className="whitespace-nowrap px-4 py-3.5 text-center tabular-nums">
                  {formatKstDateTime(report.submittedAt)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </ListShell>
  );
}

function actionsOf(row: ReportRow): ActionItem[] {
  const { report, round } = row;
  const id = report.id;
  if (report.status === "SUBMITTED") {
    return [
      {
        key: "review",
        label: "검토 시작",
        dialog: {
          title: "검토를 시작할까요?",
          body: "제출된 매출·비용과 증빙을 검토하는 단계로 넘깁니다.",
          confirm: "검토 시작",
        },
        run: startReviewAction.bind(null, id),
      },
    ];
  }
  if (report.status === "REVIEWING") {
    return [
      {
        key: "reject",
        label: "반려",
        tone: "danger",
        dialog: {
          title: "실적을 반려할까요?",
          body: "반려하면 발행인이 새 버전으로 다시 제출할 수 있습니다. 이전 제출본과 검토 이력은 보존됩니다.",
          confirm: "반려",
          reasonLabel: "반려 사유 (필수)",
          reasonMax: REASON_MAX,
        },
        run: rejectReportAction.bind(null, id),
      },
      {
        key: "confirm",
        label: "실적 확정",
        dialog: {
          title: "실적을 확정할까요?",
          body: `매출 ${formatWon(report.revenueWon)} − 비용 ${formatWon(report.costWon)} = 순이익 ${formatWon(row.netProfitWon.toString())}으로 확정 실적을 기록합니다.`,
          confirm: "확정",
        },
        run: confirmReportAction.bind(null, id),
      },
    ];
  }
  if (report.status === "CONFIRMED" && !round) {
    return [
      {
        key: "round",
        label: "이익 분배 확정",
        dialog: {
          title: "이익 분배를 확정할까요?",
          body: "지금 시각의 확정 고객계좌부로 권리자와 보유 좌수를 고정하고 계좌별 분배금을 산정합니다. 이후 거래가 확정되어도 권리자와 좌수는 바뀌지 않습니다. 사업당 1회만 확정할 수 있습니다.",
          confirm: "분배 확정",
        },
        run: createRoundAction.bind(null, id),
      },
    ];
  }
  return [];
}

function ReportDetail({ row }: { row: ReportRow }) {
  const { report, application, listingName, netProfitWon, round, versions } =
    row;
  const rejected = report.status === "REJECTED";

  return (
    <section
      aria-label="사업 실적 상세"
      className="rounded-2xl border border-line bg-white px-6 py-5 shadow-card"
    >
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <h2 className="text-title-lg font-bold">사업 실적 상세</h2>
          <span className="text-small tabular-nums text-muted">
            {report.id} · {listingName} · v{report.version}
          </span>
          <ReportStatusText status={report.status} />
        </div>
        <ActionBar items={actionsOf(row)} subject={report.id} />
      </header>

      {rejected && report.rejectReason && (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-up/30 bg-[#fdecee] px-4 py-3 text-small text-up"
        >
          <p className="font-bold">반려 사유</p>
          <p className="mt-0.5 break-words">{report.rejectReason}</p>
        </div>
      )}

      <div className="mt-5 grid items-start gap-4 xl:grid-cols-3">
        <section aria-label="제출 실적" className={panel}>
          <h3 className="text-lead font-bold">제출 실적</h3>
          <div className="mt-3">
            <InfoRows
              rows={[
                ["제출 버전", `v${report.version}`],
                ["기업", application.company.name],
                ["매출", formatWon(report.revenueWon)],
                ["비용", formatWon(report.costWon)],
                [
                  report.status === "CONFIRMED"
                    ? "확정 순이익"
                    : "순이익(제출값)",
                  <span
                    key="n"
                    className={netProfitWon < BigInt(0) ? "text-up" : ""}
                  >
                    {formatWon(netProfitWon.toString())}
                  </span>,
                ],
                ["사업 진행 현황", report.summary],
                ["증빙", report.evidenceName],
                ["제출일시", formatKstDateTime(report.submittedAt)],
                [
                  "확정",
                  report.confirmedAt
                    ? `${formatKstDateTime(report.confirmedAt)} · ${report.confirmedBy}`
                    : "-",
                ],
              ]}
            />
          </div>
        </section>

        <div className="flex flex-col gap-4">
          <section aria-label="제출 버전" className={panel}>
            <h3 className="text-lead font-bold">제출 버전</h3>
            <ul className="mt-3 flex flex-col gap-1.5">
              {versions.map((item) => (
                <li key={item.id}>
                  <Link
                    href={distHref(
                      "report",
                      { page: 1, size: 5 },
                      { id: item.id },
                    )}
                    scroll={false}
                    className={`flex items-center justify-between gap-3 rounded-lg px-3 py-2 text-small transition ${
                      item.id === report.id
                        ? "bg-[#dcebf6] font-bold"
                        : "bg-[#f4f6fa] hover:bg-brand-soft"
                    }`}
                  >
                    <span className="tabular-nums">
                      v{item.version} · {item.id}
                    </span>
                    <ReportStatusText status={item.status} />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
          <section aria-label="처리 이력" className={panel}>
            <h3 className="text-lead font-bold">처리 이력</h3>
            <div className="mt-3">
              <Timeline entries={report.history} />
            </div>
          </section>
        </div>

        <section aria-label="분배 산정" className={panel}>
          <h3 className="text-lead font-bold">분배 산정</h3>
          {round ? (
            <>
              <div className="mt-3">
                <InfoRows
                  rows={[
                    ["이익 분배", round.id],
                    ["기준일", round.baseDate],
                    [
                      "기준 시각",
                      `${formatKstDateTime(round.baseAt)} (${round.timezone})`,
                    ],
                    ["확정 분배 재원", formatWon(round.fundsWon)],
                    [
                      "투자자 배분율",
                      `${Number(round.investorShareBp) / 100}%`,
                    ],
                    ["대상 좌수", formatUnits(round.totalUnits)],
                    ["투자자 분배 합계", formatWon(round.investorTotalWon)],
                    ["기업 몫", formatWon(round.companyWon)],
                  ]}
                />
              </div>
              <h4 className="mt-5 text-body font-bold">
                계좌별 분배 예정액 ({round.items.length}명)
              </h4>
              <div className="mt-2">
                <RoundItems
                  rows={round.items}
                  emptyText="기준일 권리자가 없습니다."
                />
              </div>
            </>
          ) : (
            <p className="py-12 text-center text-small text-muted">
              {report.status === "CONFIRMED"
                ? "이익 분배를 아직 확정하지 않았습니다."
                : `${REPORT_STATUS_LABELS[report.status]} 상태에서는 분배를 산정하지 않습니다. 실적이 확정되면 산정할 수 있습니다.`}
            </p>
          )}
        </section>
      </div>
    </section>
  );
}

export const ReportWorkspace = asyncView(async function ReportWorkspace({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const { query, selectedId } = parseDistQuery("report", await searchParams);
  const { items, totalCount } = await read<
    typeof import("../store").searchReports
  >("features/distribution/store/searchReports", query);
  const counts = await read<typeof import("../store").countReports>(
    "features/distribution/store/countReports",
    query,
  );
  const detail =
    (selectedId
      ? await read<typeof import("../store").getReportRow>(
          "features/distribution/store/getReportRow",
          selectedId,
        )
      : null) ??
    items[0] ??
    null;

  return (
    <>
      <PageHeader
        breadcrumbs={[
          { label: "홈", href: "/" },
          { label: "권리·사업관리" },
          { label: "사업 실적 및 분배금 산정" },
        ]}
        title="사업 실적 및 분배금 산정"
      />
      <DistTabs view="report" counts={counts} query={query} />
      <DistFilters view="report" query={query} dateLabel="제출일" />
      <ReportTable
        items={items}
        totalCount={totalCount}
        query={query}
        selectedId={detail?.report.id}
      />
      {detail ? (
        <ReportDetail row={detail} />
      ) : (
        <section className="flex min-h-[200px] items-center justify-center rounded-2xl border border-line bg-white text-body text-muted shadow-card">
          목록에서 실적을 선택하면 상세가 표시됩니다.
        </section>
      )}
    </>
  );
});

export function DistWorkspaceSkeleton() {
  return (
    <>
      <div className="h-[100px] animate-pulse rounded-2xl bg-white/60" />
      <div className="h-[56px] animate-pulse rounded-2xl bg-white/60" />
      <div className="h-[76px] animate-pulse rounded-2xl border border-line bg-white shadow-card" />
      <div className="h-[300px] animate-pulse rounded-2xl border border-line bg-white shadow-card" />
      <div className="h-[420px] animate-pulse rounded-2xl border border-line bg-white shadow-card" />
    </>
  );
}
