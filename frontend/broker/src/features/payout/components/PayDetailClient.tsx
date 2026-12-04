import { useEffect, useState, useTransition, type ReactNode } from "react";
import type { HistoryEntry } from "@/features/applications/types";
import { formatKstDateTime } from "@/shared/lib/datetime";
import { CheckIcon, FileTextIcon } from "@/shared/ui/icons";
import {
  completePayoutAction,
  registerPlanAction,
  requestPayoutAction,
} from "../actions";
import { MEMO_MAX, type ActionResult, type PayStatus } from "../types";
import { PayStatusText } from "./PayStatusText";

type TabKey = "basic" | "info" | "history" | "files";
type Mode = "plan" | "execute" | "complete";
type Rows = Array<[string, string]>;

export interface PayView {
  productNo: string;
  title: string;
  status: PayStatus;
  canPlan: boolean;
  planReason: string;
  canExecute: boolean;
  executeReason: string;
  canComplete: boolean;
  completeReason: string;
  left: Rows;
  right: Rows;
  calcRows: Rows;
  payRows: Rows;
  history: HistoryEntry[];
  files: Array<{ name: string; size: string }>;
  defaultPlanDate: string;
  defaultMemo: string;
  minPlanDate: string;
  netLabel: string;
}

const panel = "rounded-xl border border-line bg-white px-5 py-4";
const buttonBase =
  "flex h-11 items-center gap-2 rounded-lg px-5 text-body font-bold transition disabled:cursor-not-allowed disabled:opacity-40";

const dialogCopy = {
  execute: {
    title: "조달금 지급을 실행할까요?",
    body: "등록한 지급계좌로 실지급 예정액을 이체합니다. 같은 상품은 한 번만 실행할 수 있습니다.",
    confirm: "지급 실행",
    success: "지급을 요청했습니다. 이체 결과를 받으면 지급 완료 처리해 주세요.",
  },
  complete: {
    title: "지급을 완료 처리할까요?",
    body: "이체 결과를 받아 지급을 마무리합니다. 완료 후에는 되돌릴 수 없습니다.",
    confirm: "지급 완료",
    success: "지급을 완료했습니다.",
  },
} as const;

function InfoRows({
  rows,
  labelWidth = 150,
}: {
  rows: Rows;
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
          <dt className="bg-[#f4f6fa] px-4 py-2.5 text-muted">{label}</dt>
          <dd className="px-4 py-2.5 font-medium">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function PayDetailClient({ view }: { view: PayView }) {
  const [tab, setTab] = useState<TabKey>("basic");
  const [mode, setMode] = useState<Mode | null>(null);
  const [planDate, setPlanDate] = useState(view.defaultPlanDate);
  const [memo, setMemo] = useState(view.defaultMemo);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!mode) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMode(null);
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [mode]);

  function open(next: Mode) {
    setPlanDate(view.defaultPlanDate);
    setMemo(view.defaultMemo);
    setError(null);
    setMessage(null);
    setMode(next);
  }

  function submit() {
    if (!mode) return;
    setError(null);
    startTransition(async () => {
      let result: ActionResult;
      let success: string;
      if (mode === "plan") {
        result = await registerPlanAction(view.productNo, planDate, memo);
        success = "지급계획을 등록했습니다. 지급을 실행할 수 있습니다.";
      } else if (mode === "execute") {
        result = await requestPayoutAction(view.productNo);
        success = dialogCopy.execute.success;
      } else {
        result = await completePayoutAction(view.productNo);
        success = dialogCopy.complete.success;
      }
      if (result.ok) {
        setMessage(success);
        setMode(null);
        if (mode === "plan") setTab("info");
      } else {
        setError(result.message);
      }
    });
  }

  const tabs: Array<{ key: TabKey; label: string }> = [
    { key: "basic", label: "기본정보" },
    { key: "info", label: "지급 정보" },
    { key: "history", label: "지급 이력" },
    { key: "files", label: "첨부파일" },
  ];

  const basicPanel = (
    <section aria-label="상품 기본정보" className={panel}>
      <h3 className="text-lead font-bold">상품 기본정보</h3>
      <div className="mt-3 grid gap-x-8 xl:grid-cols-2">
        <InfoRows rows={view.left} />
        <div>
          <div className="grid grid-cols-[150px_1fr] border-b border-line/70 text-small">
            <dt className="bg-[#f4f6fa] px-4 py-2.5 text-muted">지급상태</dt>
            <dd className="px-4 py-2.5">
              <PayStatusText status={view.status} />
            </dd>
          </div>
          <InfoRows rows={view.right} />
        </div>
      </div>
    </section>
  );

  const infoPanel = (
    <div className="grid items-start gap-4 xl:grid-cols-2">
      <section aria-label="지급 금액" className={panel}>
        <h3 className="text-lead font-bold">지급 금액</h3>
        <div className="mt-3">
          <InfoRows rows={view.calcRows} />
        </div>
        <p className="mt-3 text-small text-muted">
          확정 조달금액(최종 발행 좌수 × 1좌 금액)에서 발행 주선 수수료를 차감해
          지급합니다. 시연 정책 수수료율은 2%입니다.
        </p>
      </section>
      <section aria-label="지급 진행" className={panel}>
        <h3 className="text-lead font-bold">지급 진행</h3>
        <div className="mt-3">
          <InfoRows rows={view.payRows} />
        </div>
      </section>
    </div>
  );

  const historyPanel =
    view.history.length === 0 ? (
      <p className={`${panel} py-12 text-center text-body text-muted`}>
        지급 이력이 없습니다.
      </p>
    ) : (
      <ol
        className={`${panel} relative flex max-w-[820px] flex-col gap-4 before:absolute before:bottom-6 before:left-[25px] before:top-6 before:w-px before:bg-line`}
      >
        {[...view.history].reverse().map((entry, index) => (
          <li key={`${entry.at}-${index}`} className="relative flex gap-3 pl-6">
            <span
              aria-hidden="true"
              className="absolute left-0 top-1.5 h-[11px] w-[11px] rounded-full bg-accent ring-4 ring-white"
            />
            <div className="min-w-0">
              <p className="text-body">
                <span className="font-bold">{entry.action}</span>
                <span className="text-muted"> · {entry.actor}</span>
              </p>
              {entry.note && (
                <p className="mt-0.5 text-small text-foreground/80">
                  {entry.note}
                </p>
              )}
              <time className="mt-0.5 block text-caption tabular-nums text-muted">
                {formatKstDateTime(entry.at)}
              </time>
            </div>
          </li>
        ))}
      </ol>
    );

  const filesPanel = (
    <section aria-label="첨부파일" className={`${panel} max-w-[720px]`}>
      <h3 className="text-lead font-bold">
        첨부파일{" "}
        <span className="text-small font-normal text-muted">
          (총 {view.files.length}건)
        </span>
      </h3>
      <ul className="mt-3 flex flex-col gap-1.5">
        {view.files.map((file) => (
          <li
            key={file.name}
            className="flex items-center gap-2.5 rounded-lg border border-line px-3 py-2.5 text-small"
          >
            <FileTextIcon className="h-4 w-4 shrink-0 text-accent" />
            <span className="min-w-0 flex-1 truncate font-medium">
              {file.name}
            </span>
            <span className="shrink-0 text-caption tabular-nums text-muted">
              {file.size}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-small text-muted">
        파일 저장소 연동 전이라 시연용 파일 정보만 표시합니다.
      </p>
    </section>
  );

  const panels: Record<TabKey, ReactNode> = {
    basic: basicPanel,
    info: infoPanel,
    history: historyPanel,
    files: filesPanel,
  };

  return (
    <section
      aria-label={`${view.title} 조달금 지급 상세`}
      className="rounded-2xl border border-line bg-white px-6 py-5 shadow-card"
    >
      <h2 className="flex items-baseline gap-3 text-title-lg font-bold">
        조달금 지급 상세
        <span className="text-body font-normal tabular-nums text-foreground/80">
          ({view.productNo})
        </span>
      </h2>

      <div
        role="tablist"
        aria-label="조달금 지급 상세 구분"
        className="mt-5 flex flex-wrap gap-1 border-b border-line"
      >
        {tabs.map((item) => {
          const selected = item.key === tab;
          return (
            <button
              key={item.key}
              id={`pay-tab-${item.key}`}
              role="tab"
              type="button"
              aria-selected={selected}
              aria-controls="pay-tabpanel"
              onClick={() => setTab(item.key)}
              className={`-mb-px border-b-[3px] px-5 py-3 text-body transition-colors ${
                selected
                  ? "border-accent font-bold text-accent"
                  : "border-transparent font-medium text-foreground/75 hover:text-accent"
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>
      <div
        id="pay-tabpanel"
        role="tabpanel"
        aria-labelledby={`pay-tab-${tab}`}
        className="mt-4"
      >
        {panels[tab]}
      </div>

      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <button
          type="button"
          disabled={!view.canPlan}
          title={view.canPlan ? undefined : view.planReason}
          onClick={() => open("plan")}
          className={`${buttonBase} border border-line bg-white text-foreground/85 hover:border-accent hover:text-accent`}
        >
          <FileTextIcon className="h-4 w-4" />
          지급계획 등록
        </button>
        <button
          type="button"
          disabled={!view.canExecute}
          title={view.canExecute ? undefined : view.executeReason}
          onClick={() => open("execute")}
          className={`${buttonBase} border border-line bg-white text-foreground/85 hover:border-accent hover:text-accent`}
        >
          <FileTextIcon className="h-4 w-4" />
          지급 실행
        </button>
        <button
          type="button"
          disabled={!view.canComplete}
          title={view.canComplete ? undefined : view.completeReason}
          onClick={() => open("complete")}
          className={`${buttonBase} bg-accent text-white shadow-[0_4px_12px_rgb(36_130_197/0.25)] hover:brightness-95`}
        >
          <CheckIcon className="h-4 w-4" />
          지급 완료
        </button>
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
            aria-labelledby="pay-dialog-title"
            onClick={(event) => event.stopPropagation()}
            className="w-full max-w-[480px] rounded-2xl bg-white px-6 py-6 shadow-lift"
          >
            <h2 id="pay-dialog-title" className="text-title font-bold">
              {mode === "plan" ? "지급계획 등록" : dialogCopy[mode].title}
            </h2>
            <p className="mt-1 text-small text-muted">
              {view.productNo} · {view.title}
            </p>
            {mode === "plan" ? (
              <div className="mt-4 flex flex-col gap-4">
                <p className="rounded-xl bg-brand-soft px-4 py-3 text-small">
                  실지급 예정액 <strong>{view.netLabel}</strong>을 기업
                  지급계좌로 지급합니다.
                </p>
                <label className="flex flex-col gap-1.5 text-small font-bold">
                  지급 예정일
                  <input
                    type="date"
                    value={planDate}
                    min={view.minPlanDate}
                    onChange={(event) => setPlanDate(event.target.value)}
                    className="h-11 rounded-lg border border-line px-3 text-body font-normal outline-none focus:border-accent"
                  />
                </label>
                <label className="flex flex-col gap-1.5 text-small font-bold">
                  비고 (선택)
                  <textarea
                    value={memo}
                    maxLength={MEMO_MAX}
                    onChange={(event) => setMemo(event.target.value)}
                    rows={3}
                    className="resize-none rounded-xl border border-line bg-[#f4f7fb] px-4 py-3 text-body font-normal outline-none transition focus:border-accent focus:bg-white"
                  />
                </label>
              </div>
            ) : (
              <p className="mt-4 rounded-xl bg-brand-soft px-4 py-3 text-small">
                {dialogCopy[mode].body}
              </p>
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
                취소
              </button>
              <button
                type="button"
                onClick={submit}
                disabled={pending || (mode === "plan" && planDate === "")}
                className="h-11 flex-1 rounded-xl bg-accent text-body font-bold text-white transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {pending
                  ? "처리 중…"
                  : mode === "plan"
                    ? "계획 등록"
                    : dialogCopy[mode].confirm}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
