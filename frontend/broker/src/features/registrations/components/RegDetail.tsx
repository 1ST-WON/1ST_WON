import { approvedAmountOf, eokWonLabel } from "@/features/applications/metrics";
import type { HistoryEntry } from "@/features/applications/types";
import { typeOf } from "@/features/contracts/store";
import { issuanceSpecOf } from "@/features/issuance-spec/spec";
import { formatUnits, formatWon, unitsForAmount } from "@/shared/lib/money";
import { formatKstDate, formatKstDateTime } from "@/shared/lib/datetime";
import { DEPOSITORY, type RegRow } from "../store";
import { REG_STATUS_LABELS } from "../types";
import { RegDetailClient, type RegView } from "./RegDetailClient";

function buildView({ registration, offering }: RegRow): RegView {
  const { application } = offering.product;
  const { filing } = offering.record;
  const offerUnits =
    unitsForAmount(
      application.offer.targetAmountWon,
      application.offer.unitPriceWon,
    ) ?? "0";
  const type = typeOf(application);
  const spec = issuanceSpecOf(application.id);

  // 증권신고 단계의 처리(접수·수리·효력)에 전자등록 처리를 이어 붙여 시간순으로 보여 준다.
  const filingSteps: HistoryEntry[] = [
    filing.submittedAt && {
      at: filing.submittedAt,
      actor: "증권사",
      action: "신고서 접수",
    },
    filing.acceptedAt && {
      at: filing.acceptedAt,
      actor: "금융위원회",
      action: "심사 완료",
    },
    filing.effectiveAt && {
      at: filing.effectiveAt,
      actor: "금융위원회",
      action: "효력 발생",
    },
  ].filter((entry): entry is HistoryEntry => Boolean(entry));
  const timeline = [...filingSteps, ...registration.history].sort((a, b) =>
    a.at.localeCompare(b.at),
  );

  const regRows: RegView["regRows"] = [
    ["신고서 유형", type],
    [
      "신고서 제출일",
      filing.submittedAt ? formatKstDate(filing.submittedAt) : "-",
    ],
    ["전자등록번호", registration.registrationNo ?? "-"],
    [
      "등록일",
      registration.decidedAt ? formatKstDate(registration.decidedAt) : "-",
    ],
    ["등록 상태", REG_STATUS_LABELS[registration.status]],
  ];
  if (registration.status === "FAILED")
    regRows.push(["실패 사유", registration.rejectReason ?? "-"]);

  return {
    productNo: registration.productNo,
    title: application.project.title,
    status: registration.status,
    basic: [
      ["상품명", application.project.title],
      ["기업명", application.company.name],
      ["증권 유형", type],
      ["공모 모집금액", eokWonLabel(approvedAmountOf(application))],
      ["1좌 금액", formatWon(application.offer.unitPriceWon)],
      ["총 모집 좌수", formatUnits(offerUnits)],
      [
        "발행 명세",
        spec
          ? `${spec.specNo} (${spec.issued ? "발행 진행" : "발행 취소"})`
          : "-",
      ],
      ["최종 발행 수량", formatUnits(registration.units)],
      ["확정 조달금액", spec ? formatWon(spec.confirmedAmountWon) : "-"],
      [
        "투자자 이익배분율",
        spec ? `${Number(spec.investorShareBp) / 100}%` : "-",
      ],
    ],
    regRows,
    infoRows: [
      ["등록기관", DEPOSITORY],
      ["요청일시", formatKstDateTime(registration.requestedAt)],
      ["요청자", registration.requestedBy],
      [
        "처리일시",
        registration.decidedAt
          ? formatKstDateTime(registration.decidedAt)
          : "-",
      ],
      ["전자등록번호", registration.registrationNo ?? "-"],
      [
        "등록 좌수",
        registration.status === "APPROVED"
          ? formatUnits(registration.units)
          : "-",
      ],
      ["처리 결과", REG_STATUS_LABELS[registration.status]],
    ],
    timeline,
  };
}

export function RegDetail({ row }: { row: RegRow }) {
  const view = buildView(row);
  // 처리 결과가 바뀌면 대화상자·입력 상태를 서버 값으로 다시 맞춘다.
  return (
    <RegDetailClient
      key={`${view.productNo}-${view.status}-${view.timeline.length}`}
      view={view}
    />
  );
}
