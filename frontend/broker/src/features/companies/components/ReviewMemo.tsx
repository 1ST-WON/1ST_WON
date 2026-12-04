import { useState, useTransition } from "react";
import { EditIcon } from "@/shared/ui/icons";
import { saveMemoAction } from "../actions";
import { MEMO_MAX } from "../types";

export function ReviewMemo({
  companyId,
  initialMemo,
  editable,
}: {
  companyId: string;
  initialMemo: string;
  editable: boolean;
}) {
  const [memo, setMemo] = useState(initialMemo);
  const [message, setMessage] = useState<{
    tone: "error" | "success";
    text: string;
  } | null>(null);
  const [pending, startTransition] = useTransition();

  function save() {
    setMessage(null);
    startTransition(async () => {
      const result = await saveMemoAction(companyId, memo);
      setMessage(
        result.ok
          ? { tone: "success", text: "메모를 저장했습니다." }
          : { tone: "error", text: result.message },
      );
    });
  }

  return (
    <section
      aria-label="검토 메모"
      className="rounded-xl border border-line bg-white px-4 py-4"
    >
      <h3 className="flex items-center gap-2 text-body font-bold">
        <EditIcon className="h-5 w-5 text-accent" />
        검토 메모
      </h3>
      <textarea
        value={memo}
        maxLength={MEMO_MAX}
        readOnly={!editable}
        onChange={(event) => setMemo(event.target.value)}
        rows={5}
        aria-label="검토 메모 내용"
        placeholder={
          editable ? "검토 의견을 입력하세요." : "작성된 메모가 없습니다."
        }
        className="mt-3 w-full resize-none rounded-lg border border-line bg-[#fbfcfe] px-3 py-2.5 text-small outline-none transition focus:border-accent focus:bg-white read-only:bg-[#f4f6fa]"
      />
      <div className="mt-1 flex items-center justify-between gap-3">
        <p
          role={message?.tone === "error" ? "alert" : "status"}
          className={`text-caption font-medium ${message?.tone === "error" ? "text-up" : "text-emerald-700"}`}
        >
          {message?.text}
        </p>
        <span className="text-caption tabular-nums text-muted">
          {memo.length} / {MEMO_MAX}
        </span>
      </div>
      {editable && (
        <button
          type="button"
          onClick={save}
          disabled={pending || memo.trim() === initialMemo.trim()}
          className="mt-2 h-9 w-full rounded-lg border border-accent text-small font-bold text-accent transition hover:bg-brand-soft disabled:cursor-not-allowed disabled:border-line disabled:text-muted disabled:hover:bg-transparent"
        >
          {pending ? "저장 중…" : "메모 저장"}
        </button>
      )}
    </section>
  );
}
