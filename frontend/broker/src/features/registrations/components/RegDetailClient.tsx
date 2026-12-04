import { useEffect, useState, useTransition } from "react";
import type { HistoryEntry } from "@/features/applications/types";
import { formatKstDateTime } from "@/shared/lib/datetime";
import { CheckIcon, DownloadIcon, FileTextIcon } from "@/shared/ui/icons";
import {
  approveRegistrationAction,
  rejectRegistrationAction,
  startRegistrationProcessingAction,
} from "../actions";
import { REASON_MAX, type ActionResult, type RegStatus } from "../types";
import { RegStatusText } from "./RegStatusText";

type Mode = "approve" | "reject" | "info";
type Rows = Array<[string, string]>;

export interface RegView {
  productNo: string;
  title: string;
  status: RegStatus;
  basic: Rows;
  regRows: Rows;
  infoRows: Rows;
  timeline: HistoryEntry[];
}

const panel = "rounded-xl border border-line bg-white px-5 py-4";
const buttonBase =
  "flex h-10 items-center gap-2 rounded-lg px-4 text-small font-medium transition disabled:cursor-not-allowed disabled:opacity-40";

function InfoRows({ rows }: { rows: Rows }) {
  return (
    <dl>
      {rows.map(([label, value]) => (
        <div
          key={label}
          className="grid grid-cols-[120px_1fr] border-b border-line/70 text-small last:border-0"
        >
          <dt className="bg-[#f4f6fa] px-3 py-2.5 text-muted">{label}</dt>
          <dd className="whitespace-pre-line px-3 py-2.5 font-medium">
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function RegDetailClient({ view }: { view: RegView }) {
  const [mode, setMode] = useState<Mode | null>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const waiting = view.status === "REQUESTED" || view.status === "PROCESSING";
  const canStart = view.status === "REQUESTED";

  useEffect(() => {
    if (!mode) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMode(null);
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [mode]);

  function open(next: Mode) {
    setReason("");
    setError(null);
    setMessage(null);
    setMode(next);
  }

  function submit() {
    if (mode !== "approve" && mode !== "reject") return;
    setError(null);
    startTransition(async () => {
      const result: ActionResult =
        mode === "approve"
          ? await approveRegistrationAction(view.productNo)
          : await rejectRegistrationAction(view.productNo, reason);
      if (result.ok) {
        setMessage(
          mode === "approve"
            ? "전자등록을 승인 처리했습니다. 전자등록번호가 부여됩니다."
            : "실패 처리했습니다. 다시 요청할 수 있습니다.",
        );
        setMode(null);
      } else {
        setError(result.message);
      }
    });
  }

  function startProcessing() {
    setError(null);
    startTransition(async () => {
      const result = await startRegistrationProcessingAction(view.productNo);
      setMessage(
        result.ok
          ? "예탁결제원이 요청을 접수해 처리 중으로 바뀌었습니다."
          : result.message,
      );
    });
  }

  const registered = view.status === "APPROVED";
  const reasonWaiting = registered
    ? undefined
    : "전자등록이 완료된 상품만 내려받을 수 있습니다.";

  return (
    <section
      aria-label={`${view.title} 전자등록 상세`}
      className="rounded-2xl border border-line bg-white px-6 py-5 shadow-card"
    >
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-baseline gap-3">
          <h2 className="text-title-lg font-bold">전자등록 상세</h2>
          <span className="text-small tabular-nums text-muted">
            ({view.productNo})
          </span>
          <RegStatusText status={view.status} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled
            title={reasonWaiting ?? "시연 데이터라 내려받을 파일이 없습니다."}
            className={`${buttonBase} border border-line bg-white text-foreground/85`}
          >
            <DownloadIcon className="h-4 w-4" />
            전자등록증 다운로드
          </button>
          <button
            type="button"
            onClick={() => open("info")}
            className={`${buttonBase} border border-line bg-white text-foreground/85 hover:border-accent hover:text-accent`}
          >
            <FileTextIcon className="h-4 w-4" />
            등록 정보 조회
          </button>
          <button
            type="button"
            disabled={!canStart || pending}
            title={
              canStart
                ? undefined
                : "요청 상태의 건만 처리를 시작할 수 있습니다."
            }
            onClick={startProcessing}
            className={`${buttonBase} border border-line bg-white text-foreground/85 hover:border-accent hover:text-accent`}
          >
            처리 시작
          </button>
          <button
            type="button"
            disabled={!waiting}
            title={
              waiting
                ? undefined
                : "요청 또는 처리 중 상태의 건만 실패 처리할 수 있습니다."
            }
            onClick={() => open("reject")}
            className={`${buttonBase} border border-line bg-white text-foreground/85 hover:border-up hover:text-up`}
          >
            실패
          </button>
          <button
            type="button"
            disabled={!waiting}
            title={
              waiting
                ? undefined
                : "요청 또는 처리 중 상태의 건만 승인할 수 있습니다."
            }
            onClick={() => open("approve")}
            className={`${buttonBase} bg-accent text-white shadow-[0_4px_12px_rgb(36_130_197/0.25)] hover:brightness-95`}
          >
            <CheckIcon className="h-4 w-4" />
            등록 승인
          </button>
        </div>
      </header>

      <div className="mt-5 grid items-start gap-4 xl:grid-cols-[1fr_1fr_1fr]">
        <section aria-label="상품 기본정보" className={panel}>
          <h3 className="text-lead font-bold">상품 기본정보</h3>
          <div className="mt-3">
            <InfoRows rows={view.basic} />
          </div>
        </section>
        <section aria-label="신고 및 등록 정보" className={panel}>
          <h3 className="text-lead font-bold">신고 및 등록 정보</h3>
          <div className="mt-3">
            <InfoRows rows={view.regRows} />
          </div>
        </section>
        <section aria-label="진행 이력" className={panel}>
          <h3 className="text-lead font-bold">진행 이력</h3>
          <ol className="relative mt-4 flex flex-col gap-4 before:absolute before:bottom-3 before:left-[11px] before:top-3 before:w-px before:bg-line">
            {view.timeline.map((entry, index) => {
              const last = index === view.timeline.length - 1;
              const rejected = entry.action === "전자등록 실패";
              return (
                <li
                  key={`${entry.at}-${index}`}
                  className="relative flex items-start gap-3"
                >
                  <span
                    aria-hidden="true"
                    className={`relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 text-[11px] font-bold ${
                      rejected
                        ? "border-up bg-up text-white"
                        : last
                          ? "border-accent bg-accent text-white"
                          : "border-accent bg-white text-accent"
                    }`}
                  >
                    {rejected ? "✕" : last ? "" : "✓"}
                  </span>
                  <div className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-3">
                    <div className="min-w-0">
                      <p
                        className={`text-body font-bold ${rejected ? "text-up" : ""}`}
                      >
                        {entry.action}
                      </p>
                      {entry.note && (
                        <p
                          className={`text-small ${rejected ? "text-up" : "text-foreground/80"}`}
                        >
                          {entry.note}
                        </p>
                      )}
                    </div>
                    <time
                      className={`text-small tabular-nums ${rejected ? "text-up" : "text-accent"}`}
                    >
                      {formatKstDateTime(entry.at)}
                    </time>
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      </div>

      {message && (
        <p
          role="status"
          className="fixed bottom-6 right-6 z-50 max-w-[420px] rounded-xl bg-navy px-5 py-3 text-small font-medium text-white shadow-lift"
        >
          {message}
          <button
            type="button"
            onClick={() => setMessage(null)}
            className="ml-3 text-white/70 underline"
          >
            닫기
          </button>
        </p>
      )}

      {mode && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4"
          onClick={() => setMode(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="reg-dialog-title"
            onClick={(event) => event.stopPropagation()}
            className="w-full max-w-[480px] rounded-2xl bg-white px-6 py-6 shadow-lift"
          >
            <h2 id="reg-dialog-title" className="text-title font-bold">
              {mode === "info"
                ? "등록 정보 조회"
                : mode === "approve"
                  ? "전자등록을 승인 처리할까요?"
                  : "전자등록을 실패 처리할까요?"}
            </h2>
            <p className="mt-1 text-small text-muted">
              {view.productNo} · {view.title}
            </p>
            {mode === "info" && (
              <div className="mt-4">
                <InfoRows rows={view.infoRows} />
              </div>
            )}
            {mode === "approve" && (
              <p className="mt-4 rounded-xl bg-brand-soft px-4 py-3 text-small">
                예탁결제원이 전자등록을 완료한 것으로 기록하고 전자등록번호를
                부여합니다. 완료 후에는 되돌릴 수 없습니다.
              </p>
            )}
            {mode === "reject" && (
              <label className="mt-4 flex flex-col gap-1.5 text-small font-bold">
                실패 사유 (필수)
                <textarea
                  value={reason}
                  maxLength={REASON_MAX}
                  onChange={(event) => setReason(event.target.value)}
                  rows={4}
                  placeholder="전자등록이 실패한 사유를 입력하세요."
                  className="w-full resize-none rounded-xl border border-line bg-[#f4f7fb] px-4 py-3 text-body font-normal outline-none transition focus:border-accent focus:bg-white"
                />
              </label>
            )}
            {error && (
              <p
                role="alert"
                className="mt-3 rounded-xl bg-[#fdecee] px-4 py-2.5 text-small font-medium text-up"
              >
                {error}
              </p>
            )}
            <div className="mt-5 flex gap-2">
              <button
                type="button"
                onClick={() => setMode(null)}
                className="h-11 flex-1 rounded-xl border border-line text-body font-bold text-foreground/80 hover:border-accent hover:text-accent"
              >
                {mode === "info" ? "닫기" : "취소"}
              </button>
              {mode !== "info" && (
                <button
                  type="button"
                  onClick={submit}
                  disabled={
                    pending || (mode === "reject" && reason.trim() === "")
                  }
                  className={`h-11 flex-1 rounded-xl text-body font-bold text-white transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-40 ${
                    mode === "reject" ? "bg-up" : "bg-accent"
                  }`}
                >
                  {pending
                    ? "처리 중…"
                    : mode === "reject"
                      ? "실패 처리"
                      : "등록 승인"}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
