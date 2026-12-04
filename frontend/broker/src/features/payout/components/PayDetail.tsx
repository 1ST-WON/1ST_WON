import { issuanceSpecOf } from "@/features/issuance-spec/spec";
import { formatKstDateTime, kstDateKey } from "@/shared/lib/datetime";
import { formatUnits, formatWon } from "@/shared/lib/money";
import type { PayoutRow } from "../store";
import { ISSUANCE_FEE_PERCENT } from "../types";
import { PayDetailClient, type PayView } from "./PayDetailClient";

const dash = "-";

function buildView(row: PayoutRow): PayView {
  const { payout, application } = row;
  const status = payout.status;
  const issuedDate = kstDateKey(payout.issuanceConfirmedAt);
  // 지급 예정일 기본값: 발행 확정 다음 날
  const nextDay = new Date(Date.parse(`${issuedDate}T00:00:00Z`) + 86_400_000)
    .toISOString()
    .slice(0, 10);

  const files: PayView["files"] = [
    { name: `토큰발행_대사결과_${payout.productNo}.pdf`, size: "0.4MB" },
    { name: `투자계약서_${application.company.name}.pdf`, size: "1.2MB" },
  ];
  if (status === "PAID")
    files.push({ name: `지급확인서_${payout.productNo}.pdf`, size: "0.2MB" });

  return {
    productNo: payout.productNo,
    title: application.project.title,
    status,
    canPlan: status === "READY" || status === "PLANNED",
    planReason: "지급을 실행한 뒤에는 지급계획을 바꿀 수 없습니다.",
    canExecute: status === "PLANNED",
    executeReason:
      status === "READY"
        ? "먼저 지급계획을 등록해 주세요."
        : status === "EXECUTING"
          ? "이미 지급을 요청했습니다."
          : "이미 지급이 완료되었습니다.",
    canComplete: status === "EXECUTING",
    completeReason:
      status === "PAID"
        ? "이미 지급이 완료되었습니다."
        : "지급을 실행한 뒤 완료 처리할 수 있습니다.",
    left: [
      ["상품번호", payout.productNo],
      ["상품명", application.project.title],
      ["기업명", application.company.name],
      ["모집금액", formatWon(row.totalWon)],
      ["배정금액", formatWon(row.totalWon)],
      [
        "배정확정일",
        row.allocationConfirmedAt
          ? kstDateKey(row.allocationConfirmedAt)
          : dash,
      ],
    ],
    right: [
      ["지급예정일", payout.planDate ?? dash],
      ["지급계좌", payout.account ?? dash],
      ["비고", payout.memo || dash],
    ],
    calcRows: [
      ["발행 명세", issuanceSpecOf(application.id)?.specNo ?? dash],
      ["최종 발행 좌수", formatUnits(payout.units)],
      ["확정 조달금액", formatWon(row.totalWon)],
      ["발행 주선 수수료율", `${ISSUANCE_FEE_PERCENT}%`],
      ["발행 주선 수수료", formatWon(row.feeWon)],
      ["실지급 예정액", formatWon(row.netWon)],
      ["총사업비", formatWon(row.projectCostWon)],
      ["기업 자체부담금", formatWon(row.selfFundedWon)],
    ],
    payRows: [
      ["발행 확정", formatKstDateTime(payout.issuanceConfirmedAt)],
      [
        "지급계획 등록",
        payout.plannedAt ? formatKstDateTime(payout.plannedAt) : dash,
      ],
      [
        "지급 요청",
        payout.requestedAt ? formatKstDateTime(payout.requestedAt) : dash,
      ],
      ["이체 번호", payout.transferId ?? dash],
      [
        "지급 완료",
        payout.completedAt ? formatKstDateTime(payout.completedAt) : dash,
      ],
    ],
    history: payout.history,
    files,
    defaultPlanDate: payout.planDate ?? nextDay,
    defaultMemo: payout.memo,
    minPlanDate: issuedDate,
    netLabel: formatWon(row.netWon),
  };
}

export function PayDetail({ row }: { row: PayoutRow }) {
  const view = buildView(row);
  // 상태가 바뀌면 탭과 대화상자 상태를 서버 값으로 다시 맞춘다.
  return (
    <PayDetailClient
      key={`${view.productNo}-${view.status}-${view.history.length}`}
      view={view}
    />
  );
}
