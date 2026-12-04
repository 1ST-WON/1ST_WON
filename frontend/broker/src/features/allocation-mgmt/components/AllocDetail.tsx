import { eokWonLabel } from "@/features/applications/metrics";
import { ALLOCATION_OUTCOME_LABELS } from "@/features/subscriptions/types";
import { formatBp } from "@/shared/lib/percent";
import { formatKstDateTime, kstDateKey } from "@/shared/lib/datetime";
import { formatUnits, formatWon } from "@/shared/lib/money";
import {
  competitionOf,
  reviewChecks,
  verdictOf,
  type AllocRow,
} from "../store";
import { AllocDetailClient, type AllocView } from "./AllocDetailClient";

function buildView(row: AllocRow): AllocView {
  const { listing } = row;
  const { application, settings } = listing.offering.product;
  const terms = settings.terms;
  const publication = listing.offering.record.publication;
  const { book } = listing;
  const allocation = book.allocation;
  const closing = book.closing;
  const checks = reviewChecks(row);
  const checksOk = checks !== null && checks.every((check) => check.ok);

  const period = publication
    ? `${kstDateKey(publication.openAt)} ~ ${kstDateKey(publication.closeAt)}`
    : "-";
  const runReason = !closing
    ? "청약 마감 처리 후 배정할 수 있습니다. 청약 현황 및 마감 관리에서 먼저 마감 처리해 주세요."
    : allocation?.confirmedAt
      ? "확정된 배정은 다시 실행할 수 없습니다."
      : "";
  const confirmReason = !allocation
    ? "배정을 먼저 실행해 주세요."
    : allocation.confirmedAt
      ? "이미 확정된 배정입니다."
      : "결과 검토 항목을 모두 충족해야 확정할 수 있습니다.";

  return {
    productNo: row.productNo,
    title: application.project.title,
    status: row.status,
    canRun: Boolean(closing) && !allocation?.confirmedAt,
    runReason,
    canConfirm: Boolean(allocation) && !allocation?.confirmedAt && checksOk,
    confirmReason,
    basic: [
      ["상품번호", row.productNo],
      ["상품명", application.project.title],
      ["기업명", application.company.name],
      ["상품 유형", "투자계약증권"],
      ["모집금액", eokWonLabel(terms?.totalAmountWon ?? "0")],
      ["모집좌수", formatUnits(row.units)],
      ["청약기간", period],
      ["청약마감일", publication ? kstDateKey(publication.closeAt) : "-"],
    ],
    verdict: verdictOf(row),
    summary: [
      ["총 청약 좌수", formatUnits(row.requestedUnits)],
      [
        "총 청약금액(증거금)",
        formatWon(
          listing.book.subscriptions
            .reduce((sum, item) => sum + BigInt(item.depositWon), BigInt(0))
            .toString(),
        ),
      ],
      [
        "청약자 수",
        `${(closing?.investorCount ?? new Set(listing.book.subscriptions.map((item) => item.investorId)).size).toLocaleString("ko-KR")}명`,
      ],
      ["모집 좌수", formatUnits(row.units)],
      ["모집률", `${row.rate}%`],
      ["경쟁률", `${competitionOf(row)}배`],
      ["최소 성립 비율", `${terms?.minSuccessRatePercent ?? "-"}%`],
      [
        "청약 마감 처리",
        closing
          ? `완료 · ${formatKstDateTime(closing.closedAt)} (${closing.closedBy})`
          : "대기",
      ],
    ],
    result: allocation
      ? [
          ["배정 결과", ALLOCATION_OUTCOME_LABELS[allocation.outcome]],
          ["신청 좌수 합계", formatUnits(allocation.requestedUnits)],
          ["발행 좌수", formatUnits(allocation.issuedUnits)],
          ["미발행 소멸 좌수", formatUnits(allocation.lapsedUnits)],
          [
            "배정 방식",
            "정수 좌 균등배정 (잔여 좌수는 접수 시각순, 동시각은 청약 ID 순)",
          ],
          [
            "이익배분",
            `기업 ${formatBp(allocation.companyShareBp)} / 투자자 ${formatBp(allocation.investorShareBp)}`,
          ],
          [
            "계산",
            `${formatKstDateTime(allocation.computedAt)} (${allocation.computedBy})`,
          ],
          [
            "확정",
            allocation.confirmedAt
              ? `${formatKstDateTime(allocation.confirmedAt)} (${allocation.confirmedBy ?? "-"})`
              : "확정 전",
          ],
        ]
      : null,
    investors: allocation
      ? allocation.rows.map((item) => ({
          investorId: item.investorId,
          investorName: item.investorName,
          requestedUnits: item.requestedUnits,
          allocatedUnits: item.allocatedUnits,
          paymentWon: item.paymentWon,
          refundWon: item.refundWon,
        }))
      : null,
    checks,
  };
}

export function AllocDetail({ row }: { row: AllocRow }) {
  const view = buildView(row);
  // 배정 실행·확정으로 상태가 바뀌면 탭과 대화상자 상태를 서버 값으로 다시 맞춘다.
  return (
    <AllocDetailClient
      key={`${view.productNo}-${view.status}-${view.canRun}`}
      view={view}
    />
  );
}
