import { useState, useTransition } from "react";
import { FormMessage } from "./form";

type Result = { ok: true } | { ok: false; message: string };

interface ConfirmActionButtonProps {
  label: string;
  /** 누르기 전 확인 문구. 없으면 바로 실행한다. */
  confirmText?: string;
  confirmLabel?: string;
  successText?: string;
  /** 서버 액션(인자를 bind해서 넘긴다) */
  action: () => Promise<Result>;
  tone?: "primary" | "danger" | "outline";
  disabled?: boolean;
  disabledReason?: string;
}

const toneClass = {
  primary:
    "bg-accent text-white shadow-[0_4px_12px_rgb(36_130_197/0.25)] hover:brightness-95 disabled:bg-[#c9d6ea] disabled:shadow-none",
  danger: "bg-up text-white hover:brightness-95 disabled:opacity-40",
  outline:
    "border border-accent text-accent hover:bg-brand-soft disabled:opacity-40",
};

/** 확인 후 서버 액션을 실행하는 버튼. 결과 메시지를 함께 보여 준다. */
export function ConfirmActionButton({
  label,
  confirmText,
  confirmLabel = "확인",
  successText,
  action,
  tone = "primary",
  disabled = false,
  disabledReason,
}: ConfirmActionButtonProps) {
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState<{
    tone: "error" | "success";
    text: string;
  } | null>(null);
  const [pending, startTransition] = useTransition();

  function execute() {
    setMessage(null);
    startTransition(async () => {
      const result = await action();
      setConfirming(false);
      setMessage(
        result.ok
          ? successText
            ? { tone: "success", text: successText }
            : null
          : { tone: "error", text: result.message },
      );
    });
  }

  const buttonClass = `h-11 rounded-xl px-6 text-body font-bold transition disabled:cursor-not-allowed ${toneClass[tone]}`;

  return (
    <div className="flex flex-col gap-2">
      {confirming && confirmText ? (
        <div className="flex flex-col gap-3 rounded-xl border border-accent/30 bg-brand-soft px-4 py-3">
          <p className="text-body font-medium">{confirmText}</p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setConfirming(false)}
              className="h-11 flex-1 rounded-xl border border-line bg-white text-body font-bold text-foreground/80"
            >
              취소
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={execute}
              className={`${buttonClass} flex-1`}
            >
              {pending ? "처리 중…" : confirmLabel}
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          disabled={disabled || pending}
          onClick={() => (confirmText ? setConfirming(true) : execute())}
          className={buttonClass}
        >
          {pending ? "처리 중…" : label}
        </button>
      )}
      {disabled && disabledReason && (
        <p className="text-small text-muted">{disabledReason}</p>
      )}
      <FormMessage message={message} />
    </div>
  );
}
