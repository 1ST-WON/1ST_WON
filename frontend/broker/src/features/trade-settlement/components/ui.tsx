import type { ReactNode } from "react";
import {
  StatusText as BaseStatusText,
  type StatusTone,
} from "@/shared/ui/StatusText";
import type { HistoryEntry } from "@/features/applications/types";
import { formatKstDateTime } from "@/shared/lib/datetime";
import {
  SETTLEMENT_STATUS_LABELS,
  type Check,
  type SettlementStatus,
} from "../types";

export const panel = "rounded-xl border border-line bg-white px-5 py-4";

const tones: Record<SettlementStatus, StatusTone> = {
  PENDING: "neutral",
  READY: "neutral",
  TRANSFERRING: "progress",
  FINALIZED: "interim",
  SETTLED: "done",
  ON_HOLD: "fail",
};

/** 정산 상태 */
export function StatusText({ status }: { status: SettlementStatus }) {
  return (
    <BaseStatusText tone={tones[status]}>
      {SETTLEMENT_STATUS_LABELS[status]}
    </BaseStatusText>
  );
}

export function InfoRows({
  rows,
  labelWidth = 112,
}: {
  rows: Array<[string, ReactNode]>;
  labelWidth?: number;
}) {
  return (
    <dl>
      {rows.map(([label, value]) => (
        <div
          key={label}
          style={{ gridTemplateColumns: `${labelWidth}px 1fr` }}
          className="grid border-b border-line/70 text-small last:border-0"
        >
          <dt className="bg-[#f4f6fa] px-3 py-2.5 text-muted">{label}</dt>
          <dd className="min-w-0 break-words px-3 py-2.5 font-medium tabular-nums">
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export interface Step {
  label: string;
  state: "done" | "current" | "todo" | "hold";
}

/** 결제·권리이전 단계 표시. 보류된 단계는 빨갛게 표시한다. */
export function StepTrack({ steps }: { steps: Step[] }) {
  return (
    <ol
      className="grid rounded-xl bg-[#f4f6fa] px-3 py-4"
      style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}
    >
      {steps.map((step, index) => (
        <li
          key={step.label}
          className="relative flex flex-col items-center text-center"
        >
          {index > 0 && (
            <span
              aria-hidden="true"
              className={`absolute right-1/2 top-3 h-0.5 w-full -translate-y-1/2 ${
                step.state === "todo"
                  ? "bg-line"
                  : step.state === "hold"
                    ? "bg-up"
                    : "bg-accent"
              }`}
            />
          )}
          <span
            className={`relative z-10 flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold ${
              step.state === "done"
                ? "bg-accent text-white"
                : step.state === "current"
                  ? "border-2 border-accent bg-white text-accent shadow-[0_0_0_3px_#dcebf6]"
                  : step.state === "hold"
                    ? "bg-up text-white"
                    : "border-2 border-line bg-white text-muted"
            }`}
          >
            {step.state === "done" ? (
              <svg
                viewBox="0 0 16 16"
                className="h-3.5 w-3.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M3.5 8.5l3 3 6-6.5" />
              </svg>
            ) : step.state === "hold" ? (
              "!"
            ) : (
              index + 1
            )}
          </span>
          <span
            className={`mt-2 text-caption leading-tight ${step.state === "todo" ? "text-muted" : "font-bold"} ${
              step.state === "hold" ? "text-up" : ""
            }`}
          >
            {step.label}
          </span>
        </li>
      ))}
    </ol>
  );
}

/** 처리 이력(순서는 호출하는 쪽이 정한다) */
export function Timeline({ entries }: { entries: HistoryEntry[] }) {
  return (
    <ol className="relative flex flex-col gap-3.5 before:absolute before:bottom-3 before:left-[11px] before:top-3 before:w-px before:bg-line">
      {entries.map((entry, index) => {
        const held = entry.action === "보류";
        return (
          <li
            key={`${entry.at}-${index}`}
            className="relative flex items-start gap-3 text-small"
          >
            <span
              aria-hidden="true"
              className={`relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white ${
                held ? "bg-up" : "bg-emerald-500"
              }`}
            >
              {held ? "!" : "✓"}
            </span>
            <div className="min-w-0 flex-1">
              <p className={`font-bold ${held ? "text-up" : ""}`}>
                {entry.action}
                <span className="font-normal text-muted"> · {entry.actor}</span>
              </p>
              {entry.note && (
                <p
                  className={`break-words ${held ? "text-up" : "text-foreground/80"}`}
                >
                  {entry.note}
                </p>
              )}
              <time className="text-caption tabular-nums text-muted">
                {formatKstDateTime(entry.at)}
              </time>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** 검증 항목 목록. 아직 확인하지 않은 항목은 회색으로 보여 준다. */
export function CheckList({
  checks,
  pendingLabels,
}: {
  checks?: Check[];
  pendingLabels?: string[];
}) {
  if (!checks) {
    return (
      <ul className="flex flex-col gap-1.5">
        {(pendingLabels ?? []).map((label) => (
          <li
            key={label}
            className="flex items-center gap-2.5 rounded-lg bg-[#f4f6fa] px-3 py-2 text-small text-muted"
          >
            <span
              aria-hidden="true"
              className="h-4 w-4 shrink-0 rounded-full border-2 border-line bg-white"
            />
            {label}
          </li>
        ))}
      </ul>
    );
  }
  return (
    <ul className="flex flex-col gap-1.5">
      {checks.map((check) => (
        <li
          key={check.id}
          className={`flex items-start gap-2.5 rounded-lg px-3 py-2 text-small ${check.ok ? "bg-[#f4f9f6]" : "bg-[#fdecee]"}`}
        >
          <span
            aria-hidden="true"
            className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white ${
              check.ok ? "bg-emerald-500" : "bg-up"
            }`}
          >
            {check.ok ? "✓" : "✕"}
          </span>
          <div className="min-w-0">
            <p className={`font-bold ${check.ok ? "" : "text-up"}`}>
              {check.label}
            </p>
            <p
              className={`break-words text-caption ${check.ok ? "text-muted" : "text-up"}`}
            >
              {check.detail}
            </p>
          </div>
        </li>
      ))}
    </ul>
  );
}
