import type { ReactNode } from "react";
import { formatKstDateTime } from "@/shared/lib/datetime";
import { formatEok, formatFileSize, formatWon } from "@/shared/lib/money";
import { Card } from "@/shared/ui/Card";
import { FileTextIcon } from "@/shared/ui/icons";
import {
  IP_VALUATION_LABELS,
  IP_VALUATION_METHOD_LABELS,
  VALUATION_STEP_LABELS,
  type IpValuation,
  type IpValuationStatus,
  type ValuationRoundRecord,
} from "../types";

const statusStyles: Record<IpValuationStatus, string> = {
  NOT_REGISTERED: "bg-[#eef1f5] text-foreground/70",
  IN_REVIEW: "bg-brand-soft text-accent",
  RETURNED: "bg-[#fdecee] text-up",
  APPROVED: "bg-emerald-50 text-emerald-700",
  FAILED: "bg-[#fdecee] text-up",
};

function Field({
  label,
  children,
  wide,
}: {
  label: string;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <div className={`flex flex-col gap-1 ${wide ? "sm:col-span-2" : ""}`}>
      <dt className="text-small text-muted">{label}</dt>
      <dd className="text-body font-medium">{children}</dd>
    </div>
  );
}

export function ValuationResult({
  valuation,
  rounds = [],
}: {
  valuation: IpValuation;
  rounds?: ValuationRoundRecord[];
}) {
  const failed = valuation.status === "FAILED";
  return (
    <Card
      title={`평가 결과${valuation.round ? ` · ${valuation.round}차` : ""}`}
      action={
        <span
          className={`rounded-full px-2.5 py-0.5 text-caption font-bold ${statusStyles[valuation.status]}`}
        >
          {IP_VALUATION_LABELS[valuation.status]}
        </span>
      }
    >
      {valuation.status === "RETURNED" && valuation.returnReason && (
        <div className="mb-4 rounded-xl bg-[#fdecee] px-4 py-3">
          <p className="text-body font-bold text-up">
            반려되었습니다. 외부 평가를 다시 요청해 주세요.
          </p>
          <p className="mt-1 text-small text-foreground/85">
            사유: {valuation.returnReason}
          </p>
        </div>
      )}
      {failed && (
        <div className="mb-4 rounded-xl bg-[#fdecee] px-4 py-3">
          <p className="text-body font-bold text-up">
            평가를 받지 못했습니다. 실패한 평가는 확정 결과로 쓰이지 않습니다.
          </p>
          {valuation.failReason && (
            <p className="mt-1 text-small text-foreground/85">
              사유: {valuation.failReason}
            </p>
          )}
        </div>
      )}
      {valuation.process && valuation.process.length > 0 && (
        <ol className="mb-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-small">
          {valuation.process.map((item, index) => (
            <li
              key={`${item.step}-${index}`}
              className="flex items-center gap-2"
            >
              {index > 0 && (
                <span aria-hidden="true" className="text-muted">
                  →
                </span>
              )}
              <span
                className={`font-bold ${item.step === "FAILED" ? "text-up" : item.step === "COMPLETED" ? "text-emerald-700" : "text-foreground"}`}
              >
                {VALUATION_STEP_LABELS[item.step]}
              </span>
              <span className="tabular-nums text-muted">
                {formatKstDateTime(item.at)}
              </span>
            </li>
          ))}
        </ol>
      )}
      {!failed && (
        <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
          <Field label="평가기관">{valuation.evaluator}</Field>
          <Field label="평가일">
            <span className="tabular-nums">{valuation.evaluatedOn}</span>
          </Field>
          <Field label="평가금액 (참고)">
            {valuation.amountWon && (
              <span className="tabular-nums">
                {formatWon(valuation.amountWon)}{" "}
                <span className="text-small font-normal text-muted">
                  ({formatEok(valuation.amountWon)})
                </span>
              </span>
            )}
          </Field>
          <Field label="평가 방법">
            {valuation.method && IP_VALUATION_METHOD_LABELS[valuation.method]}
          </Field>
          {valuation.memo && (
            <Field label="산정 근거" wide>
              <span className="font-normal text-foreground/85">
                {valuation.memo}
              </span>
            </Field>
          )}
          {valuation.evidence && (
            <Field label="근거 자료" wide>
              <span className="flex items-center gap-3 rounded-xl border border-line px-4 py-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-accent">
                  <FileTextIcon className="h-[18px] w-[18px]" />
                </span>
                <span className="min-w-0">
                  <span className="block truncate font-bold">
                    {valuation.evidence.name}
                  </span>
                  <span className="text-small font-normal text-muted tabular-nums">
                    {formatFileSize(valuation.evidence.sizeBytes)} · 첨부{" "}
                    {formatKstDateTime(valuation.evidence.uploadedAt)}
                  </span>
                </span>
              </span>
            </Field>
          )}
        </dl>
      )}
      <dl className="mt-5 grid gap-x-6 gap-y-2 border-t border-line pt-4 text-small sm:grid-cols-2">
        {valuation.requestedBy && valuation.requestedAt && (
          <div className="flex gap-2">
            <dt className="text-muted">요청</dt>
            <dd className="tabular-nums">
              {valuation.requestedBy} ·{" "}
              {formatKstDateTime(valuation.requestedAt)}
            </dd>
          </div>
        )}
        {valuation.registeredBy && valuation.registeredAt && (
          <div className="flex gap-2">
            <dt className="text-muted">결과 수신</dt>
            <dd className="tabular-nums">
              {valuation.registeredBy} ·{" "}
              {formatKstDateTime(valuation.registeredAt)}
            </dd>
          </div>
        )}
        {valuation.reviewedBy && valuation.reviewedAt && (
          <div className="flex gap-2">
            <dt className="text-muted">
              {valuation.status === "RETURNED" ? "반려" : "승인"}
            </dt>
            <dd className="tabular-nums">
              {valuation.reviewedBy} · {formatKstDateTime(valuation.reviewedAt)}
            </dd>
          </div>
        )}
      </dl>
      {rounds.length > 0 && (
        <div className="mt-5 border-t border-line pt-4">
          <h4 className="text-small font-bold">이전 평가 회차</h4>
          <ul className="mt-2 flex flex-col gap-1.5">
            {rounds.map((item) => (
              <li
                key={item.round}
                className="flex flex-wrap items-baseline gap-x-3 rounded-lg bg-[#f4f6fa] px-3 py-2 text-small"
              >
                <span className="font-bold">{item.round}차</span>
                <span className="font-bold text-up">
                  {item.outcome === "FAILED" ? "실패" : "반려"}
                </span>
                {item.amountWon && (
                  <span className="tabular-nums">
                    {formatWon(item.amountWon)}
                  </span>
                )}
                {item.reason && (
                  <span className="min-w-0 break-words text-foreground/80">
                    {item.reason}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}
