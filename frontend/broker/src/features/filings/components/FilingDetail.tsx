import { asyncView } from "@/shared/ui/asyncView";
import { read } from "@/shared/api/portal";
import { eokWonLabel } from "@/features/applications/metrics";
import { typeOf } from "@/features/contracts/store";
import { MOCK_REGULATOR } from "@/features/offerings/store";

import { formatBp } from "@/shared/lib/percent";
import { formatKstDate, formatKstDateTime } from "@/shared/lib/datetime";
import { formatFileSize } from "@/shared/lib/money";
import { nextStepOf, type FilingRow } from "../store";
import { FilingDetailClient, type FilingView } from "./FilingDetailClient";

const dash = (
  value: string | undefined,
  format: (iso: string) => string = formatKstDateTime,
) => (value ? format(value) : "-");

async function buildView(row: FilingRow): Promise<FilingView> {
  const { offering, stage, progress, effect } = row;
  const { product, record } = offering;
  const { application, settings } = product;
  const { filing, prospectus, publication } = record;
  const events = await read<typeof import("../store").eventsOf>(
    "features/filings/store/eventsOf",
    offering,
  );
  const started = events.find((event) => event.action === "심사 착수");
  const structure = settings.structure;

  // 완료한 단계 수. 진행 중인 단계는 그 다음이다.
  const doneCount =
    stage === "WRITING"
      ? 0
      : filing.status === "SUBMITTED"
        ? 1
        : filing.status === "ACCEPTED"
          ? 3
          : 4;
  const dates = [
    dash(filing.submittedAt, formatKstDate),
    dash(started?.at, formatKstDate),
    dash(filing.acceptedAt, formatKstDate),
    dash(filing.effectiveAt, formatKstDate),
  ];
  const currentNotes = [
    "작성 중",
    started ? "(현재)" : "착수 대기",
    "(현재)",
    "효력 대기",
  ];
  const steps: FilingView["steps"] = [
    "제출 완료",
    "심사 중",
    "심사 완료",
    "효력 발생",
  ].map((label, index) => {
    const state =
      index < doneCount ? "done" : index === doneCount ? "current" : "todo";
    const note =
      state === "done"
        ? dates[index] === "-"
          ? "(완료)"
          : `(${dates[index]})`
        : state === "current"
          ? currentNotes[index]
          : "";
    return { label, state, note };
  });
  // 심사 완료 단계는 수리 이후에 완료로 표시되므로 효력 대기 중에는 효력 발생 단계가 진행 중이다.

  const docs = [
    filing.document && {
      name: filing.document.name,
      size: formatFileSize(filing.document.sizeBytes),
    },
    prospectus?.document && {
      name: prospectus.document.name,
      size: formatFileSize(prospectus.document.sizeBytes),
    },
    application.ipValuation.evidence && {
      name: application.ipValuation.evidence.name,
      size: formatFileSize(application.ipValuation.evidence.sizeBytes),
    },
  ].filter((doc): doc is { name: string; size: string } => Boolean(doc));

  const lastEvent = events.at(-1);

  return {
    productNo: row.productNo,
    title: application.project.title,
    progress,
    effect,
    next: nextStepOf(row),
    canCorrect: filing.status === "SUBMITTED",
    basic: [
      ["상품명", application.project.title],
      ["기업명", application.company.name],
      ["증권 유형", typeOf(application)],
      ["공모 모집금액", eokWonLabel(application.offer.targetAmountWon)],
      [
        "청약 기간",
        await read<
          typeof import("@/features/offering-publish/store").periodLabelOf
        >("features/offering-publish/store/periodLabelOf", offering),
      ],
      [
        "수익배분 구조",
        structure
          ? `기업 ${formatBp(structure.companyShareBp)} / 투자자 ${formatBp(structure.investorShareBp)}`
          : "-",
      ],
    ],
    steps,
    progressRows: [
      ["진행 상태", progress],
      ["담당 기관", MOCK_REGULATOR],
      ["마지막 업데이트", lastEvent ? formatKstDateTime(lastEvent.at) : "-"],
    ],
    docs,
    filingRows: [
      ["접수번호", filing.receiptNo ?? "-"],
      ["제출일시", dash(filing.submittedAt)],
      ["신고서 파일", filing.document?.name ?? "-"],
      ["제출 메모", filing.memo || "-"],
      ["정정(보완) 요구 사유", filing.correctionReason ?? "-"],
    ],
    effectRows: [
      ["효력 상태", effect],
      ["수리일시", dash(filing.acceptedAt)],
      ["효력 발생일시", dash(filing.effectiveAt)],
      [
        "효력 종료(공모 마감)",
        stage === "EXPIRED" ? dash(publication?.closeAt) : "-",
      ],
      ["안내", "효력이 발생하기 전에는 공모를 개시할 수 없습니다."],
    ],
    opinions: events
      .filter((event) => event.actor === MOCK_REGULATOR && event.note)
      .map((event) => ({
        at: event.at,
        actor: event.actor,
        text: event.note ?? "",
      })),
    history: events,
  };
}

export const FilingDetail = asyncView(async function FilingDetail({
  row,
}: {
  row: FilingRow;
}) {
  const view = await buildView(row);
  // 상태가 바뀌면 탭·입력 상태를 서버 값으로 다시 맞춘다.
  return (
    <FilingDetailClient
      key={`${view.productNo}-${view.progress}-${view.effect}-${view.history.length}`}
      view={view}
    />
  );
});
