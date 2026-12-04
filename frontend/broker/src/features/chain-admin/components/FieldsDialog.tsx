import { useEffect, useState, useTransition } from "react";
import type { ActionResult } from "../types";

export interface DialogField {
  name: string;
  label: string;
  placeholder?: string;
  multiline?: boolean;
  defaultValue?: string;
  hint?: string;
}

const buttonBase =
  "rounded-lg border px-3 text-small font-bold transition disabled:cursor-not-allowed disabled:opacity-40";

/** 입력칸이 여러 개인 처리를 대화상자로 받는 버튼. 성공하면 알림을 띄우고 서버 값을 다시 읽는다. */
export function FieldsDialog({
  label,
  title,
  description,
  fields,
  confirm,
  run,
  disabled,
  hint,
  compact,
  primary,
  demoValues,
}: {
  label: string;
  title: string;
  description?: string;
  fields: DialogField[];
  confirm: string;
  run: (values: Record<string, string>) => Promise<ActionResult>;
  disabled?: boolean;
  hint?: string;
  compact?: boolean;
  primary?: boolean;
  /** 개발 환경에서만 넘기는 시연용 값. 있으면 "시연용 값 채우기" 버튼이 나온다. */
  demoValues?: Record<string, string>;
}) {
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  function start() {
    setValues(
      Object.fromEntries(
        fields.map((field) => [field.name, field.defaultValue ?? ""]),
      ),
    );
    setError(null);
    setOpen(true);
  }

  function submit() {
    setError(null);
    startTransition(async () => {
      const result = await run(values);
      if (result.ok) {
        setOpen(false);
        setMessage(
          `${title.replace(/[을를]?\s*(할까요)?\?$/, "")} 처리했습니다.`,
        );
      } else {
        setError(result.message);
      }
    });
  }

  const height = compact ? "h-8" : "h-10";
  return (
    <>
      <button
        type="button"
        disabled={disabled}
        title={disabled ? hint : undefined}
        onClick={start}
        className={`${buttonBase} ${height} ${
          primary
            ? "border-accent bg-accent text-white hover:brightness-95"
            : "border-line bg-white text-foreground/85 hover:border-accent hover:text-accent"
        }`}
      >
        {label}
      </button>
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
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4"
          onClick={() => setOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            onClick={(event) => event.stopPropagation()}
            className="max-h-[92vh] w-full max-w-[540px] overflow-y-auto rounded-2xl bg-white px-6 py-6 shadow-lift"
          >
            <h2 className="text-title font-bold">{title}</h2>
            {description && (
              <p className="mt-2 rounded-xl bg-brand-soft px-4 py-3 text-small">
                {description}
              </p>
            )}
            <div className="mt-4 flex flex-col gap-3">
              {fields.map((field) => (
                <label
                  key={field.name}
                  className="flex flex-col gap-1.5 text-small font-bold"
                >
                  {field.label}
                  {field.multiline ? (
                    <textarea
                      rows={3}
                      value={values[field.name] ?? ""}
                      placeholder={field.placeholder}
                      spellCheck={false}
                      onChange={(event) =>
                        setValues((current) => ({
                          ...current,
                          [field.name]: event.target.value,
                        }))
                      }
                      className="resize-none rounded-xl border border-line bg-[#f4f7fb] px-3 py-2.5 text-small font-normal tabular-nums outline-none focus:border-accent focus:bg-white"
                    />
                  ) : (
                    <input
                      value={values[field.name] ?? ""}
                      placeholder={field.placeholder}
                      spellCheck={false}
                      autoComplete="off"
                      onChange={(event) =>
                        setValues((current) => ({
                          ...current,
                          [field.name]: event.target.value,
                        }))
                      }
                      className="h-11 rounded-xl border border-line bg-[#f4f7fb] px-3 text-small font-normal tabular-nums outline-none focus:border-accent focus:bg-white"
                    />
                  )}
                  {field.hint && (
                    <span className="text-caption font-normal text-muted">
                      {field.hint}
                    </span>
                  )}
                </label>
              ))}
            </div>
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
                onClick={() => setOpen(false)}
                className="h-11 flex-1 rounded-xl border border-line text-body font-bold text-foreground/80 hover:border-accent hover:text-accent"
              >
                취소
              </button>
              {demoValues && (
                <button
                  type="button"
                  onClick={() =>
                    setValues((current) => ({ ...current, ...demoValues }))
                  }
                  className="h-11 rounded-xl border border-dashed border-brand/50 px-4 text-small font-bold text-brand hover:bg-brand-soft"
                >
                  시연용 값 채우기
                </button>
              )}
              <button
                type="button"
                onClick={submit}
                disabled={pending}
                className="h-11 flex-1 rounded-xl bg-accent text-body font-bold text-white hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {pending ? "처리 중…" : confirm}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
