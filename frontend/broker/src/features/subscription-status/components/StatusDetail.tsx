import { asyncView } from "@/shared/ui/asyncView";
import { read } from "@/shared/api/portal";
import { eokWonLabel } from "@/features/applications/metrics";
import { kstDateKey, formatKstDateTime } from "@/shared/lib/datetime";
import { formatUnits, formatWon } from "@/shared/lib/money";
import { investorRows, type StatusRow } from "../store";
import { STAGE_LABELS } from "../types";
import { StatusDetailClient, type StatusView } from "./StatusDetailClient";
import { wonLabel } from "./StatusTable";

const HISTORY_ACTION = /청약|마감|공개/;

async function buildView(row: StatusRow): Promise<StatusView> {
  const { listing, stage } = row;
  const { offering, book } = listing;
  const { application, settings } = offering.product;
  const terms = settings.terms;
  const publication = offering.record.publication;
  const units = terms?.units ?? "0";
  const period = publication
    ? `${kstDateKey(publication.openAt)} ~ ${kstDateKey(publication.closeAt)}`
    : "-";
  const schedule = await read<typeof import("../store").scheduleOf>(
    "features/subscription-status/store/scheduleOf",
    application.id,
  );
  const closing = book.closing;
  const minUnits = terms?.minUnits ?? "0";
  const metMin =
    BigInt(row.totalUnits) >= BigInt(minUnits) && BigInt(minUnits) > BigInt(0);

  const stepLabel =
    stage === "SCHEDULED"
      ? "청약 예정"
      : stage === "OPEN"
        ? "청약 진행"
        : closing
          ? "마감 완료"
          : "마감 처리 대기";
  const closeReason = closing
    ? "이미 마감 처리되었습니다."
    : publication
      ? `청약 마감 일시(${formatKstDateTime(publication.closeAt)}) 이후에 마감 처리할 수 있습니다.`
      : "공개된 상품이 아닙니다.";

  const verdictBase = `모집률 ${row.achievementPercent}% (${formatUnits(row.totalUnits)} / ${formatUnits(units)})`;
  const verdict = metMin
    ? {
        ok: true,
        text: `${verdictBase} · 최소 성립 비율 ${terms?.minSuccessRatePercent ?? "100"}% 이상으로 ${stage === "CLOSED" ? "성립" : "성립 예정"}`,
      }
    : {
        ok: false,
        text: `${verdictBase} · 최소 성립 비율 ${terms?.minSuccessRatePercent ?? "100"}%에 못 미치면 모집이 취소되고 증거금이 전액 환불됩니다.`,
      };

  return {
    productNo: row.productNo,
    title: application.project.title,
    stage,
    stepLabel,
    canClose: row.closingPending,
    closeReason,
    basic: [
      ["상품명", application.project.title],
      ["기업명", application.company.name],
      ["증권 유형", "투자계약증권"],
      ["공모 모집금액", eokWonLabel(terms?.totalAmountWon ?? "0")],
      ["1좌 금액", terms ? formatWon(terms.unitPriceWon) : "-"],
      ["총 모집 좌수", formatUnits(units)],
      ["청약 기간", period],
    ],
    conditionRows: [
      ["최소 성립 비율", `${terms?.minSuccessRatePercent ?? "-"}%`],
      [
        "개인 최대 청약금액",
        settings.subscriptionLimit
          ? formatWon(settings.subscriptionLimit.perInvestorLimitWon)
          : "-",
      ],
      ["증거금률", "100%"],
      ["배정 방식", "정수 좌 균등배정"],
      ["모집 미달 처리", "모집 취소 및 전액 환불"],
    ],
    percent: row.achievementPercent,
    summaryRows: [
      ["누적 청약금액", wonLabel(row.totalDepositWon)],
      ["누적 신청좌수", formatUnits(row.totalUnits)],
      ["달성률", `${Math.round(row.achievementPercent)}%`],
      ["청약자 수", `${row.investorCount.toLocaleString("ko-KR")}명`],
      ["최소 성립 비율", `${terms?.minSuccessRatePercent ?? "-"}%`],
    ],
    scheduleRows: [
      ["청약 마감일", publication ? kstDateKey(publication.closeAt) : "-"],
      ["배정 예정일", schedule.allocationDate || "-"],
      ["납입 예정일", schedule.paymentDate || "-"],
    ],
    investors: investorRows(listing),
    subscriptions: book.subscriptions.map((item) => ({
      id: item.id,
      investorName: item.investorName,
      units: item.units,
      depositWon: item.depositWon,
      subscribedAt: item.subscribedAt,
    })),
    closingRows: closing
      ? [
          ["마감 처리", "완료"],
          ["마감 일시", formatKstDateTime(closing.closedAt)],
          ["처리자", closing.closedBy],
          ["총 청약 좌수", formatUnits(closing.totalUnits)],
          ["총 청약금액(증거금)", formatWon(closing.totalDepositWon)],
          [
            "청약자 수",
            `${closing.investorCount.toLocaleString("ko-KR")}명 · ${closing.subscriptionCount.toLocaleString("ko-KR")}건`,
          ],
        ]
      : [
          [
            "마감 처리",
            stage === "CLOSED"
              ? "대기 (처리 가능)"
              : `${STAGE_LABELS[stage]} 중 (마감 일시 이후 처리)`,
          ],
          ["현재 총 청약 좌수", formatUnits(row.totalUnits)],
          ["현재 총 청약금액", formatWon(row.totalDepositWon)],
          ["현재 청약자 수", `${row.investorCount.toLocaleString("ko-KR")}명`],
        ],
    verdict,
    history: application.history.filter((entry) =>
      HISTORY_ACTION.test(entry.action),
    ),
  };
}

export const StatusDetail = asyncView(async function StatusDetail({
  row,
}: {
  row: StatusRow;
}) {
  const view = await buildView(row);
  // 마감 처리 등으로 상태가 바뀌면 탭과 대화상자 상태를 서버 값으로 다시 맞춘다.
  return (
    <StatusDetailClient
      key={`${view.productNo}-${view.stage}-${view.canClose}-${view.history.length}`}
      view={view}
    />
  );
});
