import {
  useEffect,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from "react";
import {
  linkContractAction,
  receiveRequestAction,
  rejectRequestAction,
} from "../actions";
import type { ActionResult } from "../types";

type TabKey = "info" | "docs" | "review" | "history";
type Mode = "reject" | "receive" | "contract";

const REASON_MAX = 500;

const dialogCopy: Record<
  Mode,
  { title: string; body?: string; confirm: string; success: string }
> = {
  receive: {
    title: "발행 신청을 접수 승인할까요?",
    body: "사업 심사 승인과 접수 검토 항목이 모두 충족된 신청만 승인할 수 있습니다.",
    confirm: "접수 승인",
    success: "접수 승인했습니다. 계약 관리 연결을 진행할 수 있습니다.",
  },
  contract: {
    title: "계약 관리 단계로 연결할까요?",
    body: "연결하면 투자계약 관리에서 같은 신청 번호로 조회되며 되돌릴 수 없습니다.",
    confirm: "계약 관리 연결",
    success: "계약 관리 단계로 연결했습니다.",
  },
  reject: {
    title: "발행 신청을 반려할까요?",
    confirm: "반려 확정",
    success: "반려 처리했습니다. 기업 웹에 결과가 반영됩니다.",
  },
};

export function RequestDetailShell({
  requestId,
  title,
  badge,
  subtitle,
  docCount,
  canReject,
  canReceive,
  canContract,
  disabledReason,
  panels,
}: {
  requestId: string;
  title: string;
  badge: ReactNode;
  subtitle: ReactNode;
  docCount: number;
  canReject: boolean;
  canReceive: boolean;
  canContract: boolean;
  disabledReason: { reject: string; receive: string; contract: string };
  panels: Record<TabKey, ReactNode>;
}) {
  const [tab, setTab] = useState<TabKey>("info");
  const [mode, setMode] = useState<Mode | null>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const reasonRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!mode) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMode(null);
    };
    document.addEventListener("keydown", handleKey);
    reasonRef.current?.focus();
    return () => document.removeEventListener("keydown", handleKey);
  }, [mode]);

  function open(next: Mode) {
    setReason("");
    setError(null);
    setDone(null);
    setMode(next);
  }

  function submit() {
    if (!mode) return;
    setError(null);
    startTransition(async () => {
      let result: ActionResult;
      if (mode === "reject")
        result = await rejectRequestAction(requestId, reason);
      else if (mode === "receive")
        result = await receiveRequestAction(requestId);
      else result = await linkContractAction(requestId);
      if (result.ok) {
        setDone(dialogCopy[mode].success);
        setMode(null);
      } else {
        setError(result.message);
      }
    });
  }

  const tabs: Array<{ key: TabKey; label: string }> = [
    { key: "info", label: "신청 정보" },
    { key: "docs", label: `제출 서류 (${docCount})` },
    { key: "review", label: "접수 검토" },
    { key: "history", label: "연계 이력" },
  ];

  const buttonBase =
    "flex h-11 items-center rounded-lg px-5 text-body font-bold transition disabled:cursor-not-allowed disabled:opacity-40";

  return (
    <section
      aria-label={`${title} 상세`}
      className="flex min-w-0 flex-col rounded-2xl border border-line bg-white px-6 py-5 shadow-card"
    >
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-title font-bold">{title}</h2>
            {badge}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-small text-foreground/80">
            {subtitle}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={!canReject}
            title={canReject ? undefined : disabledReason.reject}
            onClick={() => open("reject")}
            className={`${buttonBase} border border-line bg-white text-foreground/85 hover:border-up hover:text-up`}
          >
            반려
          </button>
          <button
            type="button"
            disabled={!canReceive}
            title={canReceive ? undefined : disabledReason.receive}
            onClick={() => open("receive")}
            className={`${buttonBase} border border-line bg-white text-foreground/85 hover:border-accent hover:text-accent`}
          >
            접수 승인
          </button>
          <button
            type="button"
            disabled={!canContract}
            title={canContract ? undefined : disabledReason.contract}
            onClick={() => open("contract")}
            className={`${buttonBase} bg-accent text-white shadow-[0_4px_12px_rgb(36_130_197/0.25)] hover:brightness-95`}
          >
            계약 관리 연결
          </button>
        </div>
      </header>

      <div
        role="tablist"
        aria-label="발행 신청 상세"
        className="mt-5 flex flex-wrap gap-1 border-b border-line"
      >
        {tabs.map((item) => {
          const selected = item.key === tab;
          return (
            <button
              key={item.key}
              id={`request-tab-${item.key}`}
              role="tab"
              type="button"
              aria-selected={selected}
              aria-controls="request-tabpanel"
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
        id="request-tabpanel"
        role="tabpanel"
        aria-labelledby={`request-tab-${tab}`}
        className="mt-5"
      >
        {panels[tab]}
      </div>

      {done && (
        <p
          role="status"
          className="fixed bottom-6 right-6 z-50 rounded-xl bg-navy px-5 py-3 text-small font-medium text-white shadow-lift"
        >
          {done}
          <button
            type="button"
            onClick={() => setDone(null)}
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
            aria-labelledby="request-dialog-title"
            onClick={(event) => event.stopPropagation()}
            className="w-full max-w-[460px] rounded-2xl bg-white px-6 py-6 shadow-lift"
          >
            <h2 id="request-dialog-title" className="text-title font-bold">
              {dialogCopy[mode].title}
            </h2>
            <p className="mt-1 text-small text-muted">{title}</p>

            {mode === "reject" ? (
              <div className="mt-4 flex flex-col gap-1.5">
                <label
                  htmlFor="request-reject-reason"
                  className="text-small font-bold"
                >
                  반려 사유 (필수)
                </label>
                <textarea
                  id="request-reject-reason"
                  ref={reasonRef}
                  value={reason}
                  maxLength={REASON_MAX}
                  onChange={(event) => setReason(event.target.value)}
                  rows={4}
                  placeholder="기업에 전달될 반려 사유를 입력하세요."
                  className="resize-none rounded-xl border border-line bg-[#f4f7fb] px-4 py-3 text-body outline-none transition focus:border-accent focus:bg-white focus:shadow-[0_0_0_3px_rgb(36_130_197/0.12)]"
                />
                <p className="text-right text-caption tabular-nums text-muted">
                  {reason.length} / {REASON_MAX}
                </p>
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
                disabled={
                  pending || (mode === "reject" && reason.trim() === "")
                }
                className={`h-11 flex-1 rounded-xl text-body font-bold text-white transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-40 ${
                  mode === "reject" ? "bg-up" : "bg-accent"
                }`}
              >
                {pending ? "처리 중…" : dialogCopy[mode].confirm}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
