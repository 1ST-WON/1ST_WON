import { useEffect, useState, useTransition } from "react";

type Result = { ok: true } | { ok: false; message: string };

export interface ActionItem {
  key: string;
  label: string;
  tone?: "primary" | "danger" | "outline";
  enabled?: boolean;
  /** 비활성일 때 마우스를 올리면 보이는 이유 */
  hint?: string;
  dialog: {
    title: string;
    body?: string;
    confirm: string;
    /** 있으면 사유 입력칸을 보여 주고, 비어 있으면 실행할 수 없다. */
    reasonLabel?: string;
    reasonMax?: number;
  };
  /** 서버 액션(인자를 bind해서 넘긴다). 사유 입력이 있으면 사유가 인자로 들어간다. */
  run: (reason: string) => Promise<Result>;
}

const toneClass = {
  primary:
    "bg-accent text-white shadow-[0_4px_12px_rgb(36_130_197/0.25)] hover:brightness-95",
  danger: "border border-up bg-white text-up hover:bg-[#fdecee]",
  outline:
    "border border-line bg-white text-foreground/85 hover:border-accent hover:text-accent",
};

/** 상태에 따라 처리할 수 있는 버튼들. 누르면 확인 대화상자를 거쳐 서버 액션을 실행한다. */
export function ActionBar({
  items,
  subject,
}: {
  items: ActionItem[];
  subject?: string;
}) {
  const [active, setActive] = useState<ActionItem | null>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!active) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setActive(null);
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [active]);

  function open(item: ActionItem) {
    setReason("");
    setError(null);
    setActive(item);
  }

  function submit() {
    if (!active) return;
    setError(null);
    startTransition(async () => {
      const result = await active.run(reason.trim());
      if (result.ok) {
        setMessage(`${active.label}을(를) 처리했습니다.`);
        setActive(null);
      } else {
        setError(result.message);
      }
    });
  }

  const needsReason = Boolean(active?.dialog.reasonLabel);

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {items.map((item) => (
          <button
            key={item.key}
            type="button"
            disabled={item.enabled === false}
            title={item.enabled === false ? item.hint : undefined}
            onClick={() => open(item)}
            className={`flex h-10 items-center gap-2 rounded-lg px-4 text-small font-bold transition disabled:cursor-not-allowed disabled:opacity-40 ${toneClass[item.tone ?? "primary"]}`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {message && (
        <p
          role="status"
          className="fixed bottom-6 right-6 z-50 max-w-[460px] rounded-xl bg-navy px-5 py-3 text-small font-medium text-white shadow-lift"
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

      {active && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4"
          onClick={() => setActive(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="action-dialog-title"
            onClick={(event) => event.stopPropagation()}
            className="w-full max-w-[480px] rounded-2xl bg-white px-6 py-6 shadow-lift"
          >
            <h2 id="action-dialog-title" className="text-title font-bold">
              {active.dialog.title}
            </h2>
            {subject && (
              <p className="mt-1 text-small tabular-nums text-muted">
                {subject}
              </p>
            )}
            {active.dialog.body && (
              <p className="mt-4 rounded-xl bg-brand-soft px-4 py-3 text-small">
                {active.dialog.body}
              </p>
            )}
            {needsReason && (
              <label className="mt-4 flex flex-col gap-1.5 text-small font-bold">
                {active.dialog.reasonLabel}
                <textarea
                  value={reason}
                  maxLength={active.dialog.reasonMax ?? 500}
                  onChange={(event) => setReason(event.target.value)}
                  rows={4}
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
                onClick={() => setActive(null)}
                className="h-11 flex-1 rounded-xl border border-line text-body font-bold text-foreground/80 hover:border-accent hover:text-accent"
              >
                취소
              </button>
              <button
                type="button"
                onClick={submit}
                disabled={pending || (needsReason && reason.trim() === "")}
                className={`h-11 flex-1 rounded-xl text-body font-bold text-white transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-40 ${
                  active.tone === "danger" ? "bg-up" : "bg-accent"
                }`}
              >
                {pending ? "처리 중…" : active.dialog.confirm}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
