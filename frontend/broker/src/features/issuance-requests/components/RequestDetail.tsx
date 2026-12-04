import { asyncView } from "@/shared/ui/asyncView";
import { read } from "@/shared/api/portal";
import type { ReactNode } from "react";
import { HistoryTimeline } from "@/features/applications/components/HistoryTimeline";
import { approvedAmountOf, eokWonLabel } from "@/features/applications/metrics";
import { STATUS_LABELS } from "@/features/applications/types";
import { formatKstDate } from "@/shared/lib/datetime";
import { formatWon } from "@/shared/lib/money";
import { DownloadIcon, FileTextIcon } from "@/shared/ui/icons";
import { approvalDateOf, type RequestRow } from "../store";
import { OPEN_REQUEST_STATUSES } from "../types";
import { RequestDetailShell } from "./RequestDetailShell";
import { RequestMemo } from "./RequestMemo";
import { RequestStatusBadge } from "./RequestStatusBadge";

const panel = "rounded-xl border border-line bg-white px-5 py-5";

const InfoPanel = asyncView(async function InfoPanel({
  row,
}: {
  row: RequestRow;
}) {
  const { request, application } = row;
  const checks = await read<typeof import("../store").checksOf>(
    "features/issuance-requests/store/checksOf",
    request,
    application,
  );
  const okCount = checks.filter((check) => check.ok).length;
  const editable = OPEN_REQUEST_STATUSES.includes(request.status);

  const rows: Array<[string, ReactNode]> = [
    ["사업유형", application.project.category],
    [
      "사업 심사",
      application.status === "APPROVED"
        ? "승인 완료"
        : STATUS_LABELS[application.status],
    ],
    ["심사 승인 조달금액", eokWonLabel(approvedAmountOf(application))],
    ["희망 모집금액", eokWonLabel(request.desiredAmountWon)],
    ["희망 1좌 금액", formatWon(request.unitPriceWon)],
    ["최소 성립 비율", `${request.minSuccessRatePercent}%`],
    [
      "공모 희망 기간",
      <span key="period" className="tabular-nums">
        {request.offerFrom} ~ {request.offerTo}
      </span>,
    ],
  ];

  return (
    <div className="grid items-start gap-5 xl:grid-cols-[1.15fr_1fr]">
      <section aria-label="발행 신청 정보" className={panel}>
        <h3 className="text-lead font-bold">발행 신청 정보</h3>
        <dl className="mt-4">
          {rows.map(([label, value]) => (
            <div
              key={label}
              className="grid grid-cols-[140px_1fr] border-b border-line/70 text-body last:border-0"
            >
              <dt className="bg-[#f4f6fa] px-4 py-2.5 text-small text-muted">
                {label}
              </dt>
              <dd className="px-4 py-2.5 font-medium">{value}</dd>
            </div>
          ))}
        </dl>
        <h3 className="mt-5 text-body font-bold">신청 사유</h3>
        <p className="mt-2 rounded-lg bg-[#f4f6fa] px-4 py-3 text-small">
          {request.reason}
        </p>
      </section>

      <section aria-label="접수 검토 결과" className={panel}>
        <h3 className="text-lead font-bold">접수 검토 결과</h3>
        <p className="mt-3 flex items-center gap-4">
          <span
            className={`text-display font-bold tabular-nums ${okCount === checks.length ? "text-accent" : "text-up"}`}
          >
            {okCount}/{checks.length}
          </span>
          <span aria-hidden="true" className="h-6 w-px bg-line" />
          <span className="text-body text-foreground/80">검토 항목 충족</span>
        </p>
        <ul className="mt-3">
          {checks.map((check) => (
            <li
              key={check.id}
              className="flex items-center gap-3 border-b border-line/70 py-2 text-small last:border-0"
            >
              <span
                aria-hidden="true"
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white ${
                  check.ok ? "bg-emerald-500" : "bg-up"
                }`}
              >
                {check.ok ? "✓" : "!"}
              </span>
              <span className="font-medium">{check.label}</span>
              <span className="sr-only">{check.ok ? "충족" : "미충족"}</span>
            </li>
          ))}
        </ul>
        <div className="mt-5 border-t border-line pt-4">
          <RequestMemo
            key={request.id}
            requestId={request.id}
            initialMemo={request.memo}
            editable={editable}
          />
        </div>
      </section>
    </div>
  );
});

function DocsPanel({ row }: { row: RequestRow }) {
  const { request } = row;
  return (
    <section aria-label="제출 서류" className={`${panel} max-w-[720px]`}>
      <div className="flex items-center justify-between">
        <h3 className="flex items-center gap-2 text-lead font-bold">
          <FileTextIcon className="h-5 w-5 text-accent" />
          제출 서류
          <span className="text-small font-normal text-muted">
            총 {request.documents.length}건
          </span>
        </h3>
        <button
          type="button"
          disabled
          title="시연 데이터라 내려받을 파일이 없습니다."
          className="flex h-8 items-center gap-1 rounded-lg border border-line px-2.5 text-caption font-medium text-muted disabled:cursor-not-allowed"
        >
          전체 다운로드
          <DownloadIcon className="h-3.5 w-3.5" />
        </button>
      </div>
      <ul className="mt-3 flex flex-col gap-1.5">
        {request.documents.map((doc) => (
          <li
            key={doc.id}
            className="flex items-center gap-2.5 rounded-lg border border-line px-3 py-2.5 text-small"
          >
            <FileTextIcon className="h-4 w-4 shrink-0 text-accent" />
            <span className="min-w-0 flex-1 truncate font-medium">
              {doc.fileName}
            </span>
            <span className="shrink-0 text-caption tabular-nums text-muted">
              ({doc.size})
            </span>
          </li>
        ))}
      </ul>
      {request.documents.length < 3 && (
        <p className="mt-3 rounded-xl bg-[#fff6e5] px-4 py-2.5 text-small text-amber-800">
          필수 서류 3건 중 {3 - request.documents.length}건이 제출되지
          않았습니다.
        </p>
      )}
    </section>
  );
}

const ReviewPanel = asyncView(async function ReviewPanel({
  row,
}: {
  row: RequestRow;
}) {
  const checks = await read<typeof import("../store").checksOf>(
    "features/issuance-requests/store/checksOf",
    row.request,
    row.application,
  );
  return (
    <section aria-label="접수 검토" className={`${panel} max-w-[820px]`}>
      <h3 className="text-lead font-bold">접수 검토 항목</h3>
      <table className="mt-3 w-full text-small">
        <thead>
          <tr className="bg-[#f1f4f9] text-muted">
            <th scope="col" className="px-4 py-2 text-left font-medium">
              항목
            </th>
            <th scope="col" className="w-24 px-4 py-2 text-center font-medium">
              결과
            </th>
            <th scope="col" className="px-4 py-2 text-left font-medium">
              내용
            </th>
          </tr>
        </thead>
        <tbody>
          {checks.map((check) => (
            <tr
              key={check.id}
              className="border-b border-line/70 last:border-0"
            >
              <td className="px-4 py-3 font-medium">{check.label}</td>
              <td className="px-4 py-3 text-center">
                <span
                  className={`font-bold ${check.ok ? "text-emerald-700" : "text-up"}`}
                >
                  {check.ok ? "충족" : "미충족"}
                </span>
              </td>
              <td className="px-4 py-3 text-foreground/80">{check.detail}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-3 text-small text-muted">
        항목은 사업 심사 결과와 제출 내용으로 자동 판정됩니다. 앞의 네 항목을
        모두 충족해야 접수 승인할 수 있습니다.
      </p>
    </section>
  );
});

export function RequestDetail({ row }: { row: RequestRow }) {
  const { request, application } = row;
  const approvedAt = approvalDateOf(application);
  const open = OPEN_REQUEST_STATUSES.includes(request.status);
  const finishedReason =
    request.status === "REJECTED"
      ? "반려된 신청입니다."
      : "이미 처리가 끝난 신청입니다.";

  return (
    <RequestDetailShell
      key={request.id}
      requestId={request.id}
      title={application.project.title}
      badge={<RequestStatusBadge status={request.status} />}
      docCount={request.documents.length}
      canReject={open}
      canReceive={request.status === "WAITING"}
      canContract={request.status === "RECEIVED"}
      disabledReason={{
        reject: finishedReason,
        receive:
          request.status === "RECEIVED"
            ? "이미 접수 승인된 신청입니다."
            : finishedReason,
        contract:
          request.status === "WAITING"
            ? "먼저 접수 승인을 처리해 주세요."
            : finishedReason,
      }}
      subtitle={
        <>
          <span className="tabular-nums">{request.id}</span>
          <span aria-hidden="true" className="h-3 w-px bg-line" />
          <span>{application.company.name}</span>
          <span aria-hidden="true" className="h-3 w-px bg-line" />
          <span className="tabular-nums">
            제출일 {formatKstDate(request.submittedAt)}
          </span>
          {approvedAt && (
            <>
              <span aria-hidden="true" className="h-3 w-px bg-line" />
              <span className="tabular-nums">
                사업 심사 승인일 {formatKstDate(approvedAt)}
              </span>
            </>
          )}
        </>
      }
      panels={{
        info: <InfoPanel row={row} />,
        docs: <DocsPanel row={row} />,
        review: <ReviewPanel row={row} />,
        history: <HistoryTimeline history={request.history} />,
      }}
    />
  );
}
