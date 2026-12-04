import { asyncView } from "@/shared/ui/asyncView";
import { formatKstDateTime, formatRemaining } from "@/shared/lib/datetime";
import { formatUnits, formatWon, maxUnitsWithin } from "@/shared/lib/money";
import { AutoRefresh } from "@/shared/ui/AutoRefresh";
import { Card } from "@/shared/ui/Card";
import { ConfirmActionButton } from "@/shared/ui/ConfirmActionButton";
import { RuleList } from "@/shared/ui/form";
import { confirmClosingAction } from "../actions";
import { DEPOSIT_RATE_PERCENT, subscriptionStats } from "../store";
import { MockSubscribePanel } from "./MockSubscribePanel";
import { SubscriptionHeader, loadListing } from "./SubscriptionHeader";

/** 청약 진행 중 현황을 다시 불러오는 주기 */
const LIVE_REFRESH_MS = 10_000;
const RECENT_LIMIT = 30;

function Stat({
  label,
  value,
  sub,
}: {
  label: string;
  value: string;
  sub?: string;
}) {
  return (
    <div className="rounded-2xl border border-line bg-white px-5 py-4 shadow-card">
      <p className="text-small text-muted">{label}</p>
      <p className="mt-1 text-title font-bold tabular-nums">{value}</p>
      {sub && (
        <p className="mt-0.5 text-caption tabular-nums text-muted">{sub}</p>
      )}
    </div>
  );
}

export const StatusView = asyncView(async function StatusView({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { listing, now, phase } = await loadListing(params);
  const { offering, book } = listing;
  const { application, settings } = offering.product;
  const publication = offering.record.publication;
  const stats = subscriptionStats(listing);
  const total = BigInt(stats.units);
  const percentOfUnits =
    total === BigInt(0)
      ? 0
      : Number((BigInt(stats.totalUnits) * BigInt(100)) / total);
  const minPercent =
    total === BigInt(0)
      ? 0
      : Number((BigInt(stats.minUnits) * BigInt(100)) / total);
  const recent = [...book.subscriptions].reverse().slice(0, RECENT_LIMIT);
  const limitUnits =
    settings.terms && settings.subscriptionLimit
      ? maxUnitsWithin(
          settings.subscriptionLimit.perInvestorLimitWon,
          settings.terms.unitPriceWon,
        )
      : "0";

  return (
    <>
      {phase === "OPEN" && <AutoRefresh intervalMs={LIVE_REFRESH_MS} />}
      <SubscriptionHeader listing={listing} phase={phase} current="status" />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          label="신청 좌수"
          value={formatUnits(stats.totalUnits)}
          sub={`모집 ${formatUnits(stats.units)}`}
        />
        <Stat
          label="증거금 총액"
          value={formatWon(stats.totalDepositWon)}
          sub={`증거금 비율 ${DEPOSIT_RATE_PERCENT}%`}
        />
        <Stat
          label="경쟁률"
          value={`${stats.competitionRate} : 1`}
          sub="신청 좌수 ÷ 모집 좌수"
        />
        <Stat
          label="청약자"
          value={`${stats.investorCount}명`}
          sub={`청약 ${stats.subscriptionCount}건`}
        />
      </div>

      <div className="grid items-start gap-5 xl:grid-cols-[1fr_360px]">
        <div className="flex min-w-0 flex-col gap-5">
          <Card title="모집 대비 청약">
            <div className="relative mt-2 h-4 overflow-hidden rounded-full bg-[#eef1f5]">
              <div
                className={`h-full rounded-full ${percentOfUnits >= minPercent ? "bg-accent" : "bg-[#f0a2a8]"}`}
                style={{ width: `${Math.min(percentOfUnits, 100)}%` }}
              />
              <span
                aria-hidden="true"
                className="absolute top-0 h-full w-0.5 bg-foreground/60"
                style={{ left: `${Math.min(minPercent, 100)}%` }}
              />
            </div>
            <div className="mt-2 flex flex-wrap justify-between gap-2 text-small tabular-nums">
              <span className="font-bold">
                {percentOfUnits}%{" "}
                {percentOfUnits > 100 && (
                  <span className="text-accent">(초과 청약)</span>
                )}
              </span>
              <span className="text-muted">
                최소 성립 {formatUnits(stats.minUnits)} ({minPercent}%) ·{" "}
                {BigInt(stats.totalUnits) >= BigInt(stats.minUnits) ? (
                  <span className="font-bold text-emerald-700">충족</span>
                ) : (
                  <span className="font-bold text-up">미달</span>
                )}
              </span>
            </div>
          </Card>

          <Card
            title="최근 청약"
            action={
              <span className="text-small text-muted">
                {phase === "OPEN"
                  ? "10초마다 자동 갱신"
                  : `총 ${book.subscriptions.length}건`}
              </span>
            }
          >
            {recent.length === 0 ? (
              <p className="py-10 text-center text-body text-muted">
                아직 청약이 없습니다.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-small">
                  <thead>
                    <tr className="bg-[#f1f4f9] text-muted">
                      <th
                        scope="col"
                        className="rounded-l-lg px-3 py-2 text-left font-medium"
                      >
                        접수 시각
                      </th>
                      <th
                        scope="col"
                        className="px-3 py-2 text-left font-medium"
                      >
                        투자자
                      </th>
                      <th
                        scope="col"
                        className="px-3 py-2 text-right font-medium"
                      >
                        청약 좌수
                      </th>
                      <th
                        scope="col"
                        className="rounded-r-lg px-3 py-2 text-right font-medium"
                      >
                        증거금
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line tabular-nums">
                    {recent.map((item) => (
                      <tr key={item.id}>
                        <td className="px-3 py-2 text-muted">
                          {formatKstDateTime(item.subscribedAt)}
                        </td>
                        <td className="px-3 py-2">
                          {item.investorName}{" "}
                          <span className="text-caption text-muted">
                            {item.investorId}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right font-medium">
                          {formatUnits(item.units)}
                        </td>
                        <td className="px-3 py-2 text-right">
                          {formatWon(item.depositWon)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {book.subscriptions.length > RECENT_LIMIT && (
                  <p className="mt-2 text-caption text-muted">
                    최근 {RECENT_LIMIT}건만 표시합니다. 투자자별 합계는 배정
                    화면에서 볼 수 있습니다.
                  </p>
                )}
              </div>
            )}
          </Card>
        </div>

        <div className="flex flex-col gap-5 xl:sticky xl:top-[90px]">
          <Card title="청약 마감">
            {publication && (
              <dl className="mb-4 flex flex-col gap-1.5 text-small tabular-nums">
                <div className="flex justify-between">
                  <dt className="text-muted">청약 개시</dt>
                  <dd>{formatKstDateTime(publication.openAt)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted">청약 마감</dt>
                  <dd className="font-bold">
                    {formatKstDateTime(publication.closeAt)}
                  </dd>
                </div>
              </dl>
            )}
            {book.closing ? (
              <div className="rounded-xl bg-emerald-50 px-4 py-3 text-small">
                <p className="font-bold text-emerald-700">마감 처리 완료</p>
                <p className="mt-1 tabular-nums text-foreground/80">
                  {book.closing.closedBy} ·{" "}
                  {formatKstDateTime(book.closing.closedAt)}
                  <br />
                  {book.closing.investorCount}명 ·{" "}
                  {formatUnits(book.closing.totalUnits)} ·{" "}
                  {formatWon(book.closing.totalDepositWon)}
                </p>
              </div>
            ) : phase === "CLOSED" ? (
              <>
                <p className="mb-3 text-small text-muted">
                  마감 일시가 지나 MTS 청약 접수가 종료되었습니다. 집계를
                  확정하면 배정을 실행할 수 있습니다.
                </p>
                <ConfirmActionButton
                  label="마감 처리"
                  confirmText="현재 집계로 청약을 마감할까요? 이후 청약은 받지 않습니다."
                  confirmLabel="마감 확정"
                  action={confirmClosingAction.bind(null, application.id)}
                />
              </>
            ) : (
              <p className="rounded-xl bg-[#f1f5fb] px-4 py-3 text-small text-foreground/80">
                {phase === "OPEN" && publication
                  ? `마감 일시에 MTS 청약 접수가 자동으로 종료됩니다. 남은 시간 ${formatRemaining(now, publication.closeAt)}`
                  : "청약 개시 전입니다."}
              </p>
            )}
          </Card>

          {phase === "OPEN" && settings.terms && (
            <MockSubscribePanel
              applicationId={application.id}
              unitPriceWon={settings.terms.unitPriceWon}
              limitUnits={limitUnits}
            />
          )}

          <Card title="처리 기준">
            <RuleList
              items={[
                "청약 현황은 투자자가 청약할 때마다 갱신됩니다.",
                "마감 일시가 지나면 MTS 청약이 자동으로 거절됩니다.",
                "마감 처리로 집계를 확정해야 배정할 수 있습니다.",
                `청약증거금은 청약금액의 ${DEPOSIT_RATE_PERCENT}%입니다.`,
              ]}
              assumption="증거금 비율 100%는 시연 기준이며 설정값으로 바꿀 수 있습니다."
            />
          </Card>
        </div>
      </div>
    </>
  );
});
