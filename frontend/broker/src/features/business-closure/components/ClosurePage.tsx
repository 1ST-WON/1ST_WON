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
import { LISTING_STATUS_LABELS } from "@/features/listing-support/types";
import { shorten } from "@/features/token-issuance/chain";
import {
  CheckList,
  StepTrack,
  type Step,
} from "@/features/trade-settlement/components/ui";
import { formatKstDate, formatKstDateTime } from "@/shared/lib/datetime";
import { formatUnits } from "@/shared/lib/money";
import { failureMessageOf } from "@/shared/api/errors";
import { ActionBar, type ActionItem } from "@/shared/ui/ActionBar";
import { AsyncNotice, type AsyncNoticeData } from "@/shared/ui/AsyncNotice";
import { PageHeader } from "@/shared/ui/PageHeader";
import { StatusText, type StatusTone } from "@/shared/ui/StatusText";
import { enterStandbyAction, reconcileClosureAction } from "../actions";
import { ClosureApproval } from "./ClosureApproval";
import {
  CLOSURE_STAGE_LABELS,
  type ClosureRow,
  type ClosureStage,
} from "../store";

type RawSearchParams = Record<string, string | string[] | undefined>;

const TONE: Record<ClosureStage, StatusTone> = {
  ACTIVE: "done",
  STANDBY: "caution",
  WAITING_APPROVAL: "caution",
  PROCESSING: "progress",
  MISMATCH: "fail",
  CLOSED: "done",
};

function StageText({ stage }: { stage: ClosureStage }) {
  return (
    <StatusText tone={TONE[stage]}>{CLOSURE_STAGE_LABELS[stage]}</StatusText>
  );
}

function ClosureTable({
  items,
  totalCount,
  query,
  selectedId,
}: {
  items: ClosureRow[];
  totalCount: number;
  query: DistQuery;
  selectedId?: string;
}) {
  const th = "px-2 py-3 font-medium";
  return (
    <ListShell
      view="closure"
      title="사업 종료 목록"
      totalCount={totalCount}
      query={query}
      empty="거래 중인 종목이 없습니다. 거래가 시작된 종목이 이곳에 나타납니다."
    >
      <table className="w-full min-w-[1000px] text-small">
        <thead>
          <tr className="bg-[#f1f4f9] text-muted">
            <th scope="col" className="px-4 py-3 text-left font-medium">
              종목코드
            </th>
            <th scope="col" className={`${th} text-left`}>
              상품명
            </th>
            <th scope="col" className={`${th} text-left`}>
              기업명
            </th>
            <th scope="col" className={`${th} text-right`}>
              최초 발행량
            </th>
            <th scope="col" className={`${th} text-right`}>
              유효량
            </th>
            <th scope="col" className="px-4 py-3 text-left font-medium">
              종목 상태
            </th>
            <th scope="col" className="px-4 py-3 text-left font-medium">
              종료 상태
            </th>
            <th scope="col" className="px-4 py-3 text-center font-medium">
              종료 대기 진입
            </th>
          </tr>
        </thead>
        <tbody>
          {items.map((row) => {
            const selected = row.listing.code === selectedId;
            return (
              <tr key={row.listing.code} className={rowClass(selected)}>
                <td className="whitespace-nowrap px-4 py-3.5 tabular-nums">
                  <Link
                    href={`${distHref("closure", query, { id: row.listing.code })}#detail`}
                    aria-current={selected ? "true" : undefined}
                    className={linkClass}
                  >
                    {row.listing.code}
                  </Link>
                </td>
                <td className="px-2 py-3.5 font-bold">{row.listing.name}</td>
                <td className="px-2 py-3.5">{row.application.company.name}</td>
                <td className="whitespace-nowrap px-2 py-3.5 text-right tabular-nums">
                  {formatUnits(row.issued)}
                </td>
                <td className="whitespace-nowrap px-2 py-3.5 text-right tabular-nums">
                  {formatUnits(row.effective)}
                </td>
                <td className="whitespace-nowrap px-4 py-3.5">
                  {LISTING_STATUS_LABELS[row.listing.status]}
                </td>
                <td className="px-4 py-3.5">
                  <StageText stage={row.stage} />
                </td>
                <td className="whitespace-nowrap px-4 py-3.5 text-center tabular-nums">
                  {row.closure ? formatKstDate(row.closure.standbyAt) : "-"}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </ListShell>
  );
}

function stepsOf(stage: ClosureStage): Step[] {
  const labels = [
    "종료 대기",
    "Owner 승인",
    "권리 소멸",
    "소멸 대사",
    "종료 확정",
  ];
  const current = {
    ACTIVE: 0,
    STANDBY: 1,
    WAITING_APPROVAL: 1,
    PROCESSING: 3,
    MISMATCH: 3,
    CLOSED: 5,
  }[stage];
  return labels.map((label, index): Step => {
    if (index < current) return { label, state: "done" };
    if (index === current)
      return { label, state: stage === "MISMATCH" ? "hold" : "current" };
    return { label, state: "todo" };
  });
}

function actionsOf(row: ClosureRow): ActionItem[] {
  const code = row.listing.code;
  if (row.stage === "ACTIVE") {
    const tradable = row.listing.status === "TRADABLE";
    return [
      {
        key: "standby",
        label: "종료 대기 진입",
        enabled: tradable,
        hint: "거래 중인 종목만 종료 대기에 들어갈 수 있습니다.",
        dialog: {
          title: "종료 대기로 전환할까요?",
          body: "신규 주문을 차단하고 미체결 주문을 취소해 예약을 풉니다. 이미 체결된 건의 결제와 권리이전은 계속 처리됩니다.",
          confirm: "종료 대기 진입",
        },
        run: enterStandbyAction.bind(null, code),
      },
    ];
  }
  // 종료 대기 중에는 직원이 누를 단계가 없다. 막힌 사유(소멸 전 확인)가 풀리면 서버가 소각 명세를 만들고 Owner 승인 대기로 넘어간다.
  // Owner 승인 대기 중에는 아래 'Owner 승인' 영역에서 승인 거래를 등록한다.
  if (row.stage === "PROCESSING" || row.stage === "MISMATCH") {
    return [
      {
        key: "reconcile",
        label: row.stage === "MISMATCH" ? "소멸 재대사" : "소멸 대사 실행",
        dialog: {
          title: "소멸 대사를 실행할까요?",
          body: "온체인 총발행량, 고객계좌부 잔고, 소멸 기록이 모두 맞으면 종료를 확정합니다.",
          confirm: "대사 실행",
        },
        run: reconcileClosureAction.bind(null, code),
      },
    ];
  }
  return [];
}

function closureNoticeOf(row: ClosureRow): AsyncNoticeData | undefined {
  const { closure } = row;
  const burn = closure?.burn;
  const rows: Array<[string, string]> = [];
  if (burn) {
    rows.push(
      ["작업 ID", burn.operationId],
      ["거래 해시", shorten(burn.txHash)],
      ["접수", formatKstDateTime(burn.requestedAt)],
    );
  }
  if (row.stage === "PROCESSING") {
    return {
      state: "processing",
      title: "권리 소멸 작업을 처리 중입니다 (접수됨)",
      body: "Owner 승인을 확인했고 Operator 계정이 소각(batchBurn) 거래를 보냈습니다. 블록 확정 뒤 '소멸 대사 실행'으로 온체인 총발행량과 계좌부 잔고가 0인지 확인해야 종료가 확정됩니다.",
      rows,
    };
  }
  if (row.stage === "MISMATCH") {
    const failed =
      closure?.recon?.checks
        .filter((check) => !check.ok)
        .map((check) => check.label) ?? [];
    return {
      state: "failed",
      title: "소멸 대사가 일치하지 않습니다",
      failureCode: "BC-008",
      body: `${failureMessageOf("BC-008")} 불일치 항목: ${failed.join(", ") || "-"}. 종료는 확정되지 않았습니다. 원인을 해소한 뒤 '소멸 재대사'를 실행해 주세요.`,
      rows,
    };
  }
  return undefined;
}

const ClosureDetail = asyncView(async function ClosureDetail({
  row,
}: {
  row: ClosureRow;
}) {
  const { listing, application, closure } = row;
  const burn = closure?.burn;
  const checks = await read<typeof import("../store").readinessChecks>(
    "features/business-closure/store/readinessChecks",
    row,
  );
  const approvalState = closure?.ownerApproval
    ? "VERIFIED"
    : row.stage === "WAITING_APPROVAL"
      ? "WAITING"
      : "NOT_READY";
  // 확정 전에는 지금 보유 현황으로 미리 보여 주고, 확정 뒤에는 승인 대상 명세를 보여 준다.
  const notice = closureNoticeOf(row);
  const manifest =
    row.stage === "ACTIVE" || row.stage === "CLOSED"
      ? null
      : await read<typeof import("../store").burnManifestOf>(
          "features/business-closure/store/burnManifestOf",
          listing.code,
        );

  return (
    <section
      aria-label="사업 종료 상세"
      className="rounded-2xl border border-line bg-white px-6 py-5 shadow-card"
    >
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <h2 className="text-title-lg font-bold">사업 종료 상세</h2>
          <span className="text-small tabular-nums text-muted">
            {listing.code} · {listing.name}
          </span>
          <StageText stage={row.stage} />
        </div>
        <ActionBar items={actionsOf(row)} subject={listing.code} />
      </header>

      {notice && (
        <div className="mt-4">
          <AsyncNotice notice={notice} />
        </div>
      )}

      <div className="mt-5 grid items-start gap-4 xl:grid-cols-3">
        <div className="flex flex-col gap-4">
          <section aria-label="종료 대상" className={panel}>
            <h3 className="text-lead font-bold">종료 대상</h3>
            <div className="mt-3">
              <InfoRows
                rows={[
                  ["종목", `${listing.name} (${listing.code})`],
                  ["기업", application.company.name],
                  ["종목 상태", LISTING_STATUS_LABELS[listing.status]],
                  ["최초 발행량", formatUnits(row.issued)],
                  ["유효량", formatUnits(row.effective)],
                  [
                    "누적 소멸량",
                    formatUnits(
                      (BigInt(row.issued) - BigInt(row.effective)).toString(),
                    ),
                  ],
                  [
                    "종료 대기 진입",
                    closure
                      ? `${formatKstDateTime(closure.standbyAt)} · ${closure.standbyBy}`
                      : "-",
                  ],
                  [
                    "취소한 미체결 주문",
                    closure
                      ? closure.cancelledOrders.length > 0
                        ? closure.cancelledOrders.join(", ")
                        : "없음"
                      : "-",
                  ],
                  [
                    "종료 확정",
                    closure?.closedAt
                      ? formatKstDateTime(closure.closedAt)
                      : "-",
                  ],
                ]}
              />
            </div>
          </section>
          <section aria-label="종료 단계" className={panel}>
            <h3 className="text-lead font-bold">종료 단계</h3>
            <div className="mt-3">
              <StepTrack steps={stepsOf(row.stage)} />
            </div>
          </section>
        </div>

        <div className="flex flex-col gap-4">
          <section aria-label="권리 소멸 전 확인" className={panel}>
            <h3 className="text-lead font-bold">권리 소멸 전 확인</h3>
            <div className="mt-3">
              <CheckList checks={checks} />
            </div>
          </section>
          <section aria-label="소멸·대사 결과" className={panel}>
            <h3 className="text-lead font-bold">소멸·대사 결과</h3>
            {burn ? (
              <>
                <div className="mt-3">
                  <InfoRows
                    rows={[
                      ["operationId", burn.operationId],
                      ["txHash", shorten(burn.txHash)],
                      ["블록", `#${burn.blockNumber.toLocaleString("ko-KR")}`],
                      ["소멸 좌수", formatUnits(burn.units)],
                      ["소멸 계좌", `${burn.entries.length}개`],
                      [
                        "요청",
                        `${formatKstDateTime(burn.requestedAt)} · ${burn.requestedBy}`,
                      ],
                    ]}
                  />
                </div>
                {closure?.recon && (
                  <div className="mt-4">
                    <CheckList checks={closure.recon.checks} />
                  </div>
                )}
              </>
            ) : (
              <p className="py-10 text-center text-small text-muted">
                권리 소멸을 실행하면 결과가 표시됩니다.
              </p>
            )}
          </section>
        </div>

        <section aria-label="처리 이력" className={panel}>
          <h3 className="text-lead font-bold">처리 이력</h3>
          <div className="mt-3">
            {closure && closure.history.length > 0 ? (
              <Timeline entries={closure.history} />
            ) : (
              <p className="py-10 text-center text-small text-muted">
                종료 절차를 시작하면 이력이 표시됩니다.
              </p>
            )}
          </div>
        </section>
      </div>
      {manifest && approvalState !== "NOT_READY" && (
        <div className="mt-4">
          <ClosureApproval
            listingCode={listing.code}
            view={{
              kind: "REDEMPTION",
              tokenAddress: manifest.tokenAddress,
              ownerAddress: await read<
                typeof import("../store").burnOwnerAddress
              >(
                "features/business-closure/store/burnOwnerAddress",
                listing.code,
              ),
              total: manifest.total,
              hash: manifest.hash,
              lines: manifest.lines,
              state: approvalState,
              approval: closure?.ownerApproval,
              // 시연용 값은 개발 환경에서만 내려보낸다.
              demoTxHash:
                approvalState === "WAITING" && import.meta.env.DEV
                  ? await read<
                      typeof import("../store").demoBurnApprovalTxHash
                    >(
                      "features/business-closure/store/demoBurnApprovalTxHash",
                      listing.code,
                    )
                  : undefined,
            }}
          />
        </div>
      )}
    </section>
  );
});

export const ClosureWorkspace = asyncView(async function ClosureWorkspace({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const { query, selectedId } = parseDistQuery("closure", await searchParams);
  const { items, totalCount } = await read<
    typeof import("../store").searchClosures
  >("features/business-closure/store/searchClosures", query);
  const counts = await read<typeof import("../store").countClosures>(
    "features/business-closure/store/countClosures",
    query,
  );
  const detail =
    (selectedId
      ? await read<typeof import("../store").getClosureRow>(
          "features/business-closure/store/getClosureRow",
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
          { label: "사업 종료 및 권리 소멸 관리" },
        ]}
        title="사업 종료 및 권리 소멸 관리"
      />
      <DistTabs view="closure" counts={counts} query={query} />
      <DistFilters view="closure" query={query} dateLabel="등록일" />
      <ClosureTable
        items={items}
        totalCount={totalCount}
        query={query}
        selectedId={detail?.listing.code}
      />
      <div id="detail" aria-hidden className="-mt-5 h-0 scroll-mt-20" />
      {detail ? (
        <ClosureDetail row={detail} />
      ) : (
        <section className="flex min-h-[200px] items-center justify-center rounded-2xl border border-line bg-white text-body text-muted shadow-card">
          목록에서 종목을 선택하면 상세가 표시됩니다.
        </section>
      )}
    </>
  );
});

export { DistWorkspaceSkeleton as ClosureWorkspaceSkeleton };
