import { useState, useTransition } from "react";
import { EditIcon } from "@/shared/ui/icons";
import { saveContractMemoAction } from "../actions";
import { MEMO_MAX } from "../types";

export function ContractMemo({
  contractId,
  initialMemo,
}: {
  contractId: string;
  initialMemo: string;
}) {
  const [editing, setEditing] = useState(false);
  const [memo, setMemo] = useState(initialMemo);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function save() {
    setError(null);
    startTransition(async () => {
      const result = await saveContractMemoAction(contractId, memo);
      if (result.ok) setEditing(false);
      else setError(result.message);
    });
  }

  function cancel() {
    setMemo(initialMemo);
    setError(null);
    setEditing(false);
  }

  return (
    <section
      aria-label="담당자 메모"
      className="rounded-xl border border-line bg-white px-5 py-4"
    >
      <div className="flex items-center justify-between">
        <h3 className="text-lead font-bold">담당자 메모</h3>
        {!editing && (
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="flex h-8 items-center gap-1.5 rounded-lg border border-line px-3 text-small font-medium transition hover:border-accent hover:text-accent"
          >
            <EditIcon className="h-3.5 w-3.5" />
            수정
          </button>
        )}
      </div>
      {editing ? (
        <div className="mt-3">
          <textarea
            value={memo}
            maxLength={MEMO_MAX}
            onChange={(event) => setMemo(event.target.value)}
            rows={4}
            aria-label="담당자 메모 내용"
            autoFocus
            className="w-full resize-none rounded-lg border border-line bg-[#fbfcfe] px-3 py-2.5 text-small outline-none transition focus:border-accent focus:bg-white"
          />
          <div className="mt-1 flex items-center justify-between gap-3">
            <p role="alert" className="text-caption font-medium text-up">
              {error}
            </p>
            <span className="text-caption tabular-nums text-muted">
              {memo.length} / {MEMO_MAX}
            </span>
          </div>
          <div className="mt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={cancel}
              className="h-9 rounded-lg border border-line px-4 text-small font-bold text-foreground/80 hover:border-accent hover:text-accent"
            >
              취소
            </button>
            <button
              type="button"
              onClick={save}
              disabled={pending}
              className="h-9 rounded-lg bg-accent px-4 text-small font-bold text-white hover:brightness-95 disabled:opacity-40"
            >
              {pending ? "저장 중…" : "저장"}
            </button>
          </div>
        </div>
      ) : (
        <p className="mt-3 min-h-[56px] whitespace-pre-line rounded-lg border border-line/70 bg-[#fbfcfe] px-3 py-2.5 text-small text-foreground/85">
          {initialMemo || (
            <span className="text-muted">작성된 메모가 없습니다.</span>
          )}
        </p>
      )}
    </section>
  );
}
