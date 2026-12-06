import { asyncView } from "@/shared/ui/asyncView";
import { read } from "@/shared/api/portal";
import { eokWonLabel } from "@/features/applications/metrics";
import { typeOf } from "@/features/contracts/store";
import { MOCK_REGULATOR } from "@/features/offerings/store";

import { formatBp } from "@/shared/lib/percent";
import { formatKstDate, formatKstDateTime } from "@/shared/lib/datetime";
import { formatFileSize } from "@/shared/lib/money";
import { canSubmit, type FilingRow } from "../store";
import { FILING_TYPE_LABEL } from "../types";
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
  const structure = settings.structure;

  // 제출하면 신고 승인과 효력 발생까지 한 번에 기록되므로 제출 전이 아니면 모두 완료다.
  const doneCount = stage === "WRITING" ? 0 : 3;
  const dates = [
    dash(filing.submittedAt, formatKstDate),
    dash(filing.acceptedAt, formatKstDate),
    dash(filing.effectiveAt, formatKstDate),
  ];
  const steps: FilingView["steps"] = [
    "제출 완료",
    "신고 승인 완료",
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
          ? "제출 전"
          : "";
    return { label, state, note };
  });

  // 표시명은 문서 유형별 고정 이름을 쓴다.
  const toDoc = (
    name: string,
    doc: { sizeBytes: string; url?: string } | undefined,
  ) => doc && { name, size: formatFileSize(doc.sizeBytes), url: doc.url };
  const docs: FilingView["docs"] = [
    toDoc("증권신고서.pdf", filing.document),
    toDoc("투자설명서.pdf", prospectus?.document),
    toDoc(
      "IP 가치평가서.pdf",
      filing.ipValuationDocument ?? application.ipValuation.evidence,
    ),
  ].filter((doc) => doc !== undefined);

  const lastEvent = events.at(-1);

  return {
    productNo: row.productNo,
    title: application.project.title,
    progress,
    effect,
    canSubmit: canSubmit(row),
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
      ["신고 제출 상태", progress],
      ["담당 기관", MOCK_REGULATOR],
      ["마지막 업데이트", lastEvent ? formatKstDateTime(lastEvent.at) : "-"],
    ],
    docs,
    filingRows: [
      ["신고서 유형", FILING_TYPE_LABEL],
      ["접수번호", filing.receiptNo ?? "-"],
      ["제출일시", dash(filing.submittedAt)],
      ["신고서 파일", filing.document?.name ?? "-"],
    ],
    effectRows: [
      ["효력 상태", effect],
      ["신고 승인일시", dash(filing.acceptedAt)],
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
