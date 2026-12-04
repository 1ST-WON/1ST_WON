import { eokWonLabel } from "@/features/applications/metrics";
import { issuanceSpecOf } from "@/features/issuance-spec/spec";
import { formatKstDateTime, kstDateKey } from "@/shared/lib/datetime";
import { formatUnits, formatWon } from "@/shared/lib/money";
import type { PrRow } from "../store";
import { PrDetailClient, type PrView } from "./PrDetailClient";

const HISTORY_ACTION = /배정|환불|납입|청약 마감/;
const REFUND_LABELS = {
  NONE: "환불 없음",
  PENDING: "환불 대기",
  COMPLETED: "환불 완료",
} as const;

function buildView(row: PrRow): PrView {
  const { application, settings } = row.listing.offering.product;
  const { allocation, totals } = row;
  const refundRows = allocation.rows.filter(
    (item) => BigInt(item.refundWon) > BigInt(0),
  );
  const nonCancelled = allocation.outcome !== "FAILED";
  const spec = issuanceSpecOf(application.id);

  const reason =
    totals.refundPending > 0
      ? ""
      : BigInt(totals.refundWon) === BigInt(0)
        ? "환불할 대상이 없습니다. 납입만 처리되는 상품입니다."
        : "환불이 모두 처리되었습니다.";

  return {
    productNo: row.productNo,
    title: application.project.title,
    status: row.status,
    canProcess: totals.refundPending > 0,
    processReason: reason,
    left: [
      ["상품번호", row.productNo],
      ["상품명", application.project.title],
      ["기업명", application.company.name],
      ["모집좌수", formatUnits(settings.terms?.units ?? "0")],
      ["배정좌수", formatUnits(allocation.issuedUnits)],
      [
        "배정확정일",
        allocation.confirmedAt ? kstDateKey(allocation.confirmedAt) : "-",
      ],
    ],
    right: [
      ["모집금액", eokWonLabel(settings.terms?.totalAmountWon ?? "0")],
      ["납입금액", formatWon(totals.paymentWon)],
      ["환불금액", formatWon(totals.refundWon)],
    ],
    payments: allocation.rows.map((item) => ({
      investorId: item.investorId,
      investorName: item.investorName,
      allocatedUnits: item.allocatedUnits,
      paymentWon: item.paymentWon,
    })),
    paymentSummary: [
      ["총 청약증거금", formatWon(totals.depositWon)],
      ["총 납입금액", formatWon(totals.paymentWon)],
      [
        "납입 방식",
        nonCancelled ? "청약증거금에서 배정금액 차감" : "모집 취소로 납입 없음",
      ],
      [
        "납입 대상",
        `${allocation.rows.filter((item) => BigInt(item.paymentWon) > BigInt(0)).length.toLocaleString("ko-KR")}명`,
      ],
    ],
    refunds: refundRows.map((item) => ({
      investorId: item.investorId,
      investorName: item.investorName,
      refundWon: item.refundWon,
      statusLabel: REFUND_LABELS[item.refundStatus],
      refundedAt: item.refundedAt,
    })),
    refundSummary: [
      ["총 환불금액", formatWon(totals.refundWon)],
      ["환불 대상", `${refundRows.length.toLocaleString("ko-KR")}명`],
      ["환불 대기", `${totals.refundPending.toLocaleString("ko-KR")}명`],
      ["환불 완료", `${totals.refundCompleted.toLocaleString("ko-KR")}명`],
      [
        "정산 확인",
        `증거금 ${formatWon(totals.depositWon)} = 납입 ${formatWon(totals.paymentWon)} + 환불 ${formatWon(totals.refundWon)}`,
      ],
    ],
    spec: spec
      ? [
          ["발행 명세번호", spec.specNo],
          ["발행 여부", spec.issued ? "발행 진행" : "발행 취소 (모집 미달)"],
          ["발행단가", formatWon(spec.unitPriceWon)],
          ["최종 발행 좌수", formatUnits(spec.issuedUnits)],
          ["유효 납입 합계", formatWon(spec.paidWon)],
          [
            "확정 조달금액",
            `${formatWon(spec.confirmedAmountWon)} (최종 발행 좌수 × 발행단가)`,
          ],
          ["투자자 이익배분율", `${Number(spec.investorShareBp) / 100}%`],
          ["기업 이익배분율", `${Number(spec.companyShareBp) / 100}%`],
          [
            "발행 대상 투자자",
            `${spec.investorCount.toLocaleString("ko-KR")}명`,
          ],
          [
            "정합성",
            spec.consistent
              ? "유효 납입 = 확정 조달금액"
              : "유효 납입과 확정 조달금액이 다릅니다",
          ],
          ["명세 생성", formatKstDateTime(spec.generatedAt)],
        ]
      : null,
    history: application.history.filter((entry) =>
      HISTORY_ACTION.test(entry.action),
    ),
  };
}

export function PrDetail({ row }: { row: PrRow }) {
  const view = buildView(row);
  // 환불 처리로 상태가 바뀌면 탭과 대화상자 상태를 서버 값으로 다시 맞춘다.
  return (
    <PrDetailClient
      key={`${view.productNo}-${view.status}-${view.history.length}`}
      view={view}
    />
  );
}
