import { asyncView } from "@/shared/ui/asyncView";
import { read } from "@/shared/api/portal";
import Link from "@/shared/ui/Link";
import {
  DistFilters,
  DistTabs,
  InfoRows,
  ListShell,
  Timeline,
  linkClass,
  panel,
  rowClass,
} from "@/features/distribution/components/common";
import { DistWorkspaceSkeleton } from "@/features/distribution/components/ReportPage";
import { distHref, parseDistQuery } from "@/features/distribution/tabs";
import type { DistQuery } from "@/features/distribution/types";
import { shorten } from "@/features/token-issuance/chain";
import { formatKstDateTime } from "@/shared/lib/datetime";
import { formatUnits } from "@/shared/lib/money";
import { ActionBar, type ActionItem } from "@/shared/ui/ActionBar";
import { PageHeader } from "@/shared/ui/PageHeader";
import { StatusText, type StatusTone } from "@/shared/ui/StatusText";
import {
  checkOriginalAction,
  correctionAction,
  retryIssueAction,
} from "../actions";
import { ISSUE_STATUS_LABELS, type IssueRow, type IssueStatus } from "../store";

type RawSearchParams = Record<string, string | string[] | undefined>;

const TONE: Record<IssueStatus, StatusTone> = {
  OPEN: "fail",
  CHECKED: "caution",
  RESOLVED: "done",
};

function IssueStatusText({ status }: { status: IssueStatus }) {
  return (
    <StatusText tone={TONE[status]}>{ISSUE_STATUS_LABELS[status]}</StatusText>
  );
}

function IssueTable({
  items,
  totalCount,
  query,
  selectedId,
}: {
  items: IssueRow[];
  totalCount: number;
  query: DistQuery;
  selectedId?: string;
}) {
  const th = "px-2 py-3 font-medium";
  return (
    <ListShell
      view="ledger"
      title="원장 처리 목록"
      totalCount={totalCount}
      query={query}
      empty="실패하거나 불일치한 원장 처리가 없습니다."
    >
      <table className="w-full min-w-[1000px] text-small">
        <thead>
          <tr className="bg-[#f1f4f9] text-muted">
            <th scope="col" className="px-4 py-3 text-left font-medium">
              처리 건
            </th>
            <th scope="col" className={`${th} text-left`}>
              구분
            </th>
            <th scope="col" className={`${th} text-left`}>
              종목
            </th>
            <th scope="col" className={`${th} text-left`}>
              업무 요청 ID
            </th>
            <th scope="col" className={`${th} text-left`}>
              오류 코드
            </th>
            <th scope="col" className={`${th} text-left`}>
              사유
            </th>
            <th scope="col" className="px-4 py-3 text-left font-medium">
              처리상태
            </th>
            <th scope="col" className="px-4 py-3 text-center font-medium">
              감지일시
            </th>
          </tr>
        </thead>
        <tbody>
          {items.map(({ issue, listingName }) => {
            const selected = issue.id === selectedId;
            return (
              <tr key={issue.id} className={rowClass(selected)}>
                <td className="whitespace-nowrap px-4 py-3.5 tabular-nums">
                  <Link
                    href={`${distHref("ledger", query, { id: issue.id })}#detail`}
                    aria-current={selected ? "true" : undefined}
                    className={linkClass}
                  >
                    {issue.id}
                  </Link>
                </td>
                <td className="whitespace-nowrap px-2 py-3.5">{issue.kind}</td>
                <td className="px-2 py-3.5 font-bold">{listingName}</td>
                <td className="whitespace-nowrap px-2 py-3.5 tabular-nums">
                  {issue.requestId}
                </td>
                <td className="whitespace-nowrap px-2 py-3.5 tabular-nums">
                  {issue.errorCode}
                </td>
                <td
                  className="max-w-[280px] truncate px-2 py-3.5"
                  title={issue.reason}
                >
                  {issue.reason}
                </td>
                <td className="px-4 py-3.5">
                  <IssueStatusText status={issue.status} />
                </td>
                <td className="whitespace-nowrap px-4 py-3.5 text-center tabular-nums">
                  {formatKstDateTime(issue.detectedAt)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </ListShell>
  );
}

function actionsOf(row: IssueRow): ActionItem[] {
  const { issue } = row;
  const id = issue.id;
  if (issue.status === "OPEN") {
    return [
      {
        key: "check",
        label: "원 처리 결과 확인",
        dialog: {
          title: "원 처리 결과를 확인할까요?",
          body: "온체인 확정 여부와 DB 반영 여부를 먼저 확인합니다. 결과를 확인하기 전에는 재처리하거나 새로 이전하지 않습니다.",
          confirm: "결과 확인",
        },
        run: checkOriginalAction.bind(null, id),
      },
    ];
  }
  if (issue.status === "CHECKED") {
    return [
      {
        key: "correct",
        label: "승인된 예외 보정",
        tone: "outline",
        dialog: {
          title: "예외 보정을 승인할까요?",
          body: "담당자와 근거를 이력에 남기고 보류만 풉니다. 잔고를 임의로 덮어쓰지 않습니다.",
          confirm: "보정 승인",
          reasonLabel: "보정 근거 (필수)",
          reasonMax: 500,
        },
        run: correctionAction.bind(null, id),
      },
      {
        key: "retry",
        label: "재처리",
        dialog: {
          title: "재처리할까요?",
          body: "이미 성공한 단계는 다시 실행하지 않습니다. 온체인이 확정된 건은 원장을 다시 보내지 않고 원화·계좌부·예약 DB 작업만 다시 처리합니다.",
          confirm: "재처리",
        },
        run: retryIssueAction.bind(null, id),
      },
    ];
  }
  return [];
}

const IssueDetail = asyncView(async function IssueDetail({
  row,
}: {
  row: IssueRow;
}) {
  const { issue, listingName, companyName } = row;
  const ref = await read<typeof import("../store").ledgerRefOf>(
    "features/ledger-issues/store/ledgerRefOf",
    issue,
  );
  const impact = await read<typeof import("../store").impactOf>(
    "features/ledger-issues/store/impactOf",
    issue,
  );

  return (
    <section
      aria-label="원장 처리 상세"
      className="rounded-2xl border border-line bg-white px-6 py-5 shadow-card"
    >
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <h2 className="text-title-lg font-bold">원장 처리 상세</h2>
          <span className="text-small tabular-nums text-muted">
            {issue.id} · {listingName}
          </span>
          <IssueStatusText status={issue.status} />
        </div>
        <ActionBar items={actionsOf(row)} subject={issue.id} />
      </header>

      {issue.status !== "RESOLVED" && (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-up/30 bg-[#fdecee] px-4 py-3 text-small text-up"
        >
          <p className="font-bold">
            {issue.errorCode}{" "}
            <span className="font-normal">
              ({formatKstDateTime(issue.detectedAt)})
            </span>
          </p>
          <p className="mt-0.5 break-words">{issue.reason}</p>
        </div>
      )}

      <div className="mt-5 grid items-start gap-4 xl:grid-cols-3">
        <div className="flex flex-col gap-4">
          <section aria-label="처리 건 정보" className={panel}>
            <h3 className="text-lead font-bold">처리 건 정보</h3>
            <div className="mt-3">
              <InfoRows
                rows={[
                  ["구분", issue.kind],
                  ["종목", `${listingName} (${issue.listingCode})`],
                  ["기업", companyName],
                  ["업무 요청 ID", issue.requestId],
                  ["operationId", ref.operationId ?? "-"],
                  ["txHash", ref.txHash ? shorten(ref.txHash) : "-"],
                  [
                    "블록",
                    ref.blockNumber
                      ? `#${ref.blockNumber.toLocaleString("ko-KR")}`
                      : "-",
                  ],
                  ["처리 상태", ISSUE_STATUS_LABELS[issue.status]],
                  [
                    "해결",
                    issue.resolvedAt
                      ? `${formatKstDateTime(issue.resolvedAt)} · ${issue.resolvedBy}`
                      : "-",
                  ],
                ]}
              />
            </div>
          </section>
          {impact.length > 0 && (
            <section aria-label="영향 계좌" className={panel}>
              <h3 className="text-lead font-bold">영향 계좌</h3>
              <ul className="mt-3 flex flex-col gap-1.5">
                {impact.map((item) => (
                  <li
                    key={item.accountNo}
                    className="flex items-center justify-between gap-3 rounded-lg bg-[#f4f6fa] px-3 py-2 text-small"
                  >
                    <span>
                      <span className="font-bold">{item.role}</span>{" "}
                      <span className="tabular-nums">{item.accountNo}</span>
                      <span className="ml-1 text-muted">
                        {item.investorName}
                      </span>
                    </span>
                    <span className="tabular-nums">
                      {formatUnits(item.units)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <div className="flex flex-col gap-4">
          <section aria-label="원 처리 결과" className={panel}>
            <h3 className="text-lead font-bold">원 처리 결과</h3>
            {issue.checked ? (
              <>
                <div className="mt-3">
                  <InfoRows rows={issue.checked.rows} labelWidth={96} />
                </div>
                <p className="mt-2 text-caption tabular-nums text-muted">
                  {formatKstDateTime(issue.checked.at)} · {issue.checked.by}
                </p>
              </>
            ) : (
              <p className="py-10 text-center text-small text-muted">
                원 처리 결과를 확인하면 표시됩니다.
              </p>
            )}
          </section>
          <section aria-label="재처리 시도" className={panel}>
            <h3 className="text-lead font-bold">
              재처리 시도{" "}
              <span className="text-small font-normal text-muted">
                {issue.attempts.length}회
              </span>
            </h3>
            {issue.attempts.length === 0 ? (
              <p className="py-8 text-center text-small text-muted">
                재처리 시도가 없습니다.
              </p>
            ) : (
              <ul className="mt-3 flex flex-col gap-2">
                {issue.attempts.map((attempt, index) => (
                  <li
                    key={`${attempt.at}-${index}`}
                    className={`rounded-lg px-3 py-2 text-small ${attempt.success ? "bg-[#f4f9f6]" : "bg-[#fdecee] text-up"}`}
                  >
                    <p className="font-bold">
                      {attempt.success ? "성공" : "실패"}{" "}
                      <span className="font-normal text-muted">
                        · {attempt.by}
                      </span>
                    </p>
                    <p className="break-words">{attempt.note}</p>
                    <p className="text-caption tabular-nums text-muted">
                      {formatKstDateTime(attempt.at)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
          {issue.corrections.length > 0 && (
            <section aria-label="예외 보정" className={panel}>
              <h3 className="text-lead font-bold">예외 보정</h3>
              <ul className="mt-3 flex flex-col gap-2">
                {issue.corrections.map((item, index) => (
                  <li
                    key={`${item.at}-${index}`}
                    className="rounded-lg bg-[#f4f6fa] px-3 py-2 text-small"
                  >
                    <p className="font-bold">
                      승인{" "}
                      <span className="font-normal text-muted">
                        · {item.by}
                      </span>
                    </p>
                    <p className="break-words">{item.basis}</p>
                    <p className="text-caption tabular-nums text-muted">
                      {formatKstDateTime(item.at)}
                    </p>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <section aria-label="처리 이력" className={panel}>
          <h3 className="text-lead font-bold">처리 이력</h3>
          <div className="mt-3">
            <Timeline entries={issue.history} />
          </div>
        </section>
      </div>
    </section>
  );
});

export const LedgerWorkspace = asyncView(async function LedgerWorkspace({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  // 원인이 풀린 처리 건을 해결로 바꿀 때 현재 시각을 쓰므로 요청 시점에 계산한다.

  const { query, selectedId } = parseDistQuery("ledger", await searchParams);
  const { items, totalCount } = await read<
    typeof import("../store").searchIssues
  >("features/ledger-issues/store/searchIssues", query);
  const counts = await read<typeof import("../store").countIssues>(
    "features/ledger-issues/store/countIssues",
    query,
  );
  const detail =
    (selectedId
      ? await read<typeof import("../store").getIssueRow>(
          "features/ledger-issues/store/getIssueRow",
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
          { label: "원장관리" },
          { label: "원장 실패·불일치 및 재처리 관리" },
        ]}
        title="원장 실패·불일치 및 재처리 관리"
      />
      <DistTabs view="ledger" counts={counts} query={query} />
      <DistFilters view="ledger" query={query} dateLabel="감지일" />
      <IssueTable
        items={items}
        totalCount={totalCount}
        query={query}
        selectedId={detail?.issue.id}
      />
      <div id="detail" aria-hidden className="-mt-5 h-0 scroll-mt-20" />
      {detail ? (
        <IssueDetail row={detail} />
      ) : (
        <section className="flex min-h-[200px] items-center justify-center rounded-2xl border border-line bg-white text-body text-muted shadow-card">
          목록에서 처리 건을 선택하면 상세가 표시됩니다.
        </section>
      )}
    </>
  );
});

export { DistWorkspaceSkeleton as LedgerWorkspaceSkeleton };
