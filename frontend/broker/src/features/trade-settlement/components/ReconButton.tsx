import { useState, useTransition } from "react";
import { runReconAction } from "../actions";

/** 종목의 거래 대사를 실행한다. 결과는 별도로 기록된다. */
export function ReconButton({
  listingCode,
  label = "거래 대사 실행",
}: {
  listingCode: string;
  label?: string;
}) {
  const [message, setMessage] = useState<{
    tone: "ok" | "error";
    text: string;
  } | null>(null);
  const [pending, startTransition] = useTransition();

  function run() {
    setMessage(null);
    startTransition(async () => {
      const result = await runReconAction(listingCode);
      setMessage(
        result.ok
          ? { tone: "ok", text: "거래 대사를 실행하고 결과를 기록했습니다." }
          : { tone: "error", text: result.message },
      );
    });
  }

  return (
    <div className="flex items-center gap-3">
      {message && (
        <span
          role="status"
          className={`text-small font-medium ${message.tone === "ok" ? "text-emerald-600" : "text-up"}`}
        >
          {message.text}
        </span>
      )}
      <button
        type="button"
        onClick={run}
        disabled={pending}
        className="flex h-10 items-center gap-2 rounded-lg bg-accent px-5 text-small font-bold text-white shadow-[0_4px_12px_rgb(36_130_197/0.25)] transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-40"
      >
        {pending ? "대사 중…" : label}
      </button>
    </div>
  );
}
