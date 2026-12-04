import { asyncView } from "@/shared/ui/asyncView";
import { read } from "@/shared/api/portal";
import Link from "@/shared/ui/Link";
import {
  DistFilters,
  DistTabs,
  InfoRows,
  ListShell,
  linkClass,
  panel,
  rowClass,
} from "@/features/distribution/components/common";
import { DistWorkspaceSkeleton } from "@/features/distribution/components/ReportPage";
import { distHref, parseDistQuery } from "@/features/distribution/tabs";
import type { DistQuery } from "@/features/distribution/types";
import { CheckList } from "@/features/trade-settlement/components/ui";
import { RECON_VERDICT_LABELS } from "@/features/trade-settlement/types";
import { formatKstDateTime } from "@/shared/lib/datetime";
import { formatUnits } from "@/shared/lib/money";
import { PageHeader } from "@/shared/ui/PageHeader";
import { StatusText, type StatusTone } from "@/shared/ui/StatusText";
import {
  CUSTODIAN,
  LIFECYCLE_LABELS,
  distributionOf,
  type SecurityRow,
} from "../store";

type RawSearchParams = Record<string, string | string[] | undefined>;

const LIFECYCLE_TONE: Record<SecurityRow["lifecycle"], StatusTone> = {
  READY: "neutral",
  TRADING: "done",
  RESTRICTED: "fail",
  STANDBY: "caution",
  CLOSED: "neutral",
};

function LifecycleText({ lifecycle }: { lifecycle: SecurityRow["lifecycle"] }) {
  return (
    <StatusText tone={LIFECYCLE_TONE[lifecycle]}>
      {LIFECYCLE_LABELS[lifecycle]}
    </StatusText>
  );
}

const units = (value: bigint) => formatUnits(value.toString());

function signed(value: bigint) {
  if (value === BigInt(0)) return "-";
  return `${value > BigInt(0) ? "+" : "−"}${units(value < BigInt(0) ? -value : value)}`;
}

function SecurityTable({
  items,
  totalCount,
  query,
  selectedId,
}: {
  items: SecurityRow[];
  totalCount: number;
  query: DistQuery;
  selectedId?: string;
}) {
  const th = "px-2 py-3 font-medium";
  return (
    <ListShell
      view="securities"
      title="발행증권 목록"
      totalCount={totalCount}
      query={query}
      empty="조회할 발행증권이 없습니다. 토큰 발행이 끝난 증권이 이곳에 나타납니다."
    >
      <table className="w-full min-w-[1040px] text-small">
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
            <th scope="col" className={`${th} text-right`}>
              누적 소멸량
            </th>
            <th scope="col" className={`${th} text-right`}>
              권리자 수
            </th>
            <th scope="col" className="px-4 py-3 text-left font-medium">
              대사 상태
            </th>
            <th scope="col" className="px-4 py-3 text-left font-medium">
              증권 상태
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
                    href={`${distHref("securities", query, { id: row.listing.code })}#detail`}
                    aria-current={selected ? "true" : undefined}
                    className={linkClass}
                  >
                    {row.listing.code}
                  </Link>
                </td>
                <td className="px-2 py-3.5 font-bold">{row.listing.name}</td>
                <td className="px-2 py-3.5">{row.application.company.name}</td>
                <td className="whitespace-nowrap px-2 py-3.5 text-right tabular-nums">
                  {units(row.issued)}
                </td>
                <td className="whitespace-nowrap px-2 py-3.5 text-right tabular-nums">
                  {units(row.effective)}
                </td>
                <td className="whitespace-nowrap px-2 py-3.5 text-right tabular-nums">
                  {units(row.burned)}
                </td>
                <td className="whitespace-nowrap px-2 py-3.5 text-right tabular-nums">
                  {row.holderCount}명
                </td>
                <td
                  className={`whitespace-nowrap px-4 py-3.5 font-bold ${row.recon.verdict === "UNEXPLAINED" ? "text-up" : ""}`}
                >
                  {RECON_VERDICT_LABELS[row.recon.verdict]}
                </td>
                <td className="whitespace-nowrap px-4 py-3.5">
                  <LifecycleText lifecycle={row.lifecycle} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </ListShell>
  );
}

const SecurityDetail = asyncView(async function SecurityDetail({
  row,
}: {
  row: SecurityRow;
}) {
  const holders = await read<typeof import("../store").holdersOfSecurity>(
    "features/rights-ledger/store/holdersOfSecurity",
    row,
  );
  const buckets = distributionOf(holders);
  const events = await read<typeof import("../store").eventsOf>(
    "features/rights-ledger/store/eventsOf",
    row,
  );
  const delayed = row.recon.verdict !== "MATCHED";
  const checks = [
    {
      id: "supply",
      label: "최초 발행량 = 온체인 유효량 + 누적 소멸량",
      ok: row.issued === row.onchainTotal + row.burned,
      detail: `${units(row.issued)} = ${units(row.onchainTotal)} + ${units(row.burned)} (추가 발행 없음)`,
    },
    {
      id: "ledger",
      label: "확정 계좌 잔고 합계 = 유효량",
      ok: row.confirmedTotal === row.effective,
      detail: `${units(row.confirmedTotal)} / ${units(row.effective)}`,
    },
    {
      id: "registration",
      label: "전자등록 완료",
      ok: Boolean(row.issuance.registrationNo),
      detail: row.issuance.registrationNo,
    },
    {
      id: "recon",
      label: "거래 대사",
      // 지연·불일치는 정상으로 표시하지 않는다.
      ok: !delayed,
      detail:
        row.recon.verdict === "MATCHED"
          ? "온체인 잔고와 확정 계좌부 일치"
          : row.recon.verdict === "EXPLAINED"
            ? `DB 미반영 체결로 설명되는 차이 · 대상 계좌 ${row.recon.pending}개 (지연)`
            : "설명할 수 없는 차이가 있습니다. 원장 관리에서 확인해 주세요.",
    },
  ];

  return (
    <section
      aria-label="발행증권 상세"
      className="rounded-2xl border border-line bg-white px-6 py-5 shadow-card"
    >
      <header className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h2 className="text-title-lg font-bold">발행증권 상세</h2>
        <span className="text-small tabular-nums text-muted">
          {row.listing.code} · {row.listing.name}
        </span>
        <LifecycleText lifecycle={row.lifecycle} />
      </header>

      <div className="mt-5 grid items-start gap-4 xl:grid-cols-3">
        <div className="flex flex-col gap-4">
          <section aria-label="수량 현황" className={panel}>
            <h3 className="text-lead font-bold">수량 현황</h3>
            <div className="mt-3">
              <InfoRows
                rows={[
                  ["계좌관리기관", CUSTODIAN],
                  ["최초 발행량", units(row.issued)],
                  ["유효량", units(row.effective)],
                  ["누적 소멸량", units(row.burned)],
                  ["권리자 수", `${row.holderCount}명`],
                  ["확정 잔고 합계", units(row.confirmedTotal)],
                  [
                    "처리 중인 권리",
                    row.inFlightUnits === BigInt(0)
                      ? "없음"
                      : `${units(row.inFlightUnits)} (결제·이전 미확정)`,
                  ],
                  ["전자등록번호", row.issuance.registrationNo],
                ]}
              />
            </div>
          </section>
          <section aria-label="정합성" className={panel}>
            <h3 className="text-lead font-bold">정합성</h3>
            <div className="mt-3">
              <CheckList checks={checks} />
            </div>
          </section>
        </div>

        <div className="flex flex-col gap-4">
          <section aria-label="보유 분포" className={panel}>
            <h3 className="text-lead font-bold">보유 분포</h3>
            <table className="mt-3 w-full text-small">
              <thead className="bg-[#f1f4f9] text-muted">
                <tr>
                  <th scope="col" className="px-3 py-2 text-left font-medium">
                    구간
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">
                    권리자
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">
                    보유 좌수
                  </th>
                </tr>
              </thead>
              <tbody>
                {buckets.map((bucket) => (
                  <tr
                    key={bucket.label}
                    className="border-b border-line/70 last:border-0"
                  >
                    <td className="px-3 py-2">{bucket.label}</td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {bucket.count}명
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {units(bucket.units)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
          <section aria-label="권리자 목록" className={panel}>
            <h3 className="text-lead font-bold">
              권리자{" "}
              <span className="text-small font-normal text-muted">
                {holders.length}명
              </span>
            </h3>
            <div className="mt-3 max-h-[320px] overflow-auto rounded-xl border border-line">
              <table className="w-full min-w-[420px] text-small">
                <thead className="sticky top-0 bg-[#f1f4f9] text-muted">
                  <tr>
                    <th
                      scope="col"
                      className="px-3 py-2.5 text-left font-medium"
                    >
                      계좌
                    </th>
                    <th
                      scope="col"
                      className="px-2 py-2.5 text-left font-medium"
                    >
                      투자자
                    </th>
                    <th
                      scope="col"
                      className="px-2 py-2.5 text-right font-medium"
                    >
                      확정 잔고
                    </th>
                    <th
                      scope="col"
                      className="px-3 py-2.5 text-right font-medium"
                    >
                      처리 중
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {holders.map((holder) => (
                    <tr
                      key={holder.accountNo}
                      className="border-b border-line/70 last:border-0"
                    >
                      <td className="whitespace-nowrap px-3 py-2 tabular-nums">
                        {holder.accountNo}
                      </td>
                      <td className="px-2 py-2 font-medium">
                        {holder.investorName}
                      </td>
                      <td className="whitespace-nowrap px-2 py-2 text-right tabular-nums">
                        {units(holder.units)}
                      </td>
                      <td
                        className={`whitespace-nowrap px-3 py-2 text-right tabular-nums ${holder.inFlight === BigInt(0) ? "text-muted" : "font-bold text-accent"}`}
                      >
                        {signed(holder.inFlight)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        <section aria-label="권리 변동 이력" className={panel}>
          <h3 className="text-lead font-bold">
            권리 변동 이력{" "}
            <span className="text-small font-normal text-muted">
              {events.length}건
            </span>
          </h3>
          <ol className="relative mt-4 flex flex-col gap-4 before:absolute before:bottom-3 before:left-[5px] before:top-3 before:w-px before:bg-line">
            {[...events].reverse().map((event, index) => (
              <li
                key={`${event.at}-${index}`}
                className="relative flex gap-3 pl-6 text-small"
              >
                <span
                  aria-hidden="true"
                  className="absolute left-0 top-1.5 h-[11px] w-[11px] rounded-full bg-accent ring-4 ring-white"
                />
                <div className="min-w-0">
                  <p className="font-bold">
                    {event.kind}{" "}
                    <span className="font-normal tabular-nums text-foreground/80">
                      · {units(BigInt(event.units))}
                    </span>
                  </p>
                  <p className="break-words text-foreground/80">
                    {event.detail}
                  </p>
                  <p className="break-words text-caption tabular-nums text-muted">
                    {event.ref}
                  </p>
                  <time className="text-caption tabular-nums text-muted">
                    {formatKstDateTime(event.at)}
                  </time>
                </div>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </section>
  );
});

export const SecuritiesWorkspace = asyncView(
  async function SecuritiesWorkspace({
    searchParams,
  }: {
    searchParams: Promise<RawSearchParams>;
  }) {
    const { query, selectedId } = parseDistQuery(
      "securities",
      await searchParams,
    );
    const { items, totalCount } = await read<
      typeof import("../store").searchSecurities
    >("features/rights-ledger/store/searchSecurities", query);
    const counts = await read<typeof import("../store").countSecurities>(
      "features/rights-ledger/store/countSecurities",
      query,
    );
    const detail =
      (selectedId
        ? await read<typeof import("../store").getSecurityRow>(
            "features/rights-ledger/store/getSecurityRow",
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
            { label: "발행증권 및 권리자 관리" },
          ]}
          title="발행증권 및 권리자 관리"
        />
        <DistTabs view="securities" counts={counts} query={query} />
        <DistFilters view="securities" query={query} dateLabel="등록일" />
        <SecurityTable
          items={items}
          totalCount={totalCount}
          query={query}
          selectedId={detail?.listing.code}
        />
        <div id="detail" aria-hidden className="-mt-5 h-0 scroll-mt-20" />
        {detail ? (
          <SecurityDetail row={detail} />
        ) : (
          <section className="flex min-h-[200px] items-center justify-center rounded-2xl border border-line bg-white text-body text-muted shadow-card">
            목록에서 증권을 선택하면 상세가 표시됩니다.
          </section>
        )}
      </>
    );
  },
);

export { DistWorkspaceSkeleton as SecuritiesWorkspaceSkeleton };
