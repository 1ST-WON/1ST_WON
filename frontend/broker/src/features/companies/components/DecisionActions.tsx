import { useEffect, useRef, useState, useTransition } from "react";
import { EditIcon } from "@/shared/ui/icons";
import {
  approveCompanyAction,
  rejectCompanyAction,
  requestSupplementAction,
} from "../actions";
import type { ActionResult } from "../types";

type Mode = "approve" | "reject" | "supplement";

const REASON_MAX = 500;

const copy: Record<Mode, { title: string; confirm: string; success: string }> =
  {
    approve: {
      title: "기업 등록을 승인할까요?",
      confirm: "승인 확정",
      success: "승인했습니다. 기업 웹에 결과가 반영됩니다.",
    },
    reject: {
      title: "기업 등록을 반려할까요?",
      confirm: "반려 확정",
      success: "반려 처리했습니다. 기업 웹에 결과가 반영됩니다.",
    },
    supplement: {
      title: "보완을 요청할까요?",
      confirm: "보완 요청 보내기",
      success: "보완 요청을 보냈습니다.",
    },
  };

export function DecisionActions({
  companyId,
  companyName,
  enabled,
  disabledReason,
}: {
  companyId: string;
  companyName: string;
  enabled: boolean;
  disabledReason: string;
}) {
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
      if (mode === "approve") result = await approveCompanyAction(companyId);
      else if (mode === "reject")
        result = await rejectCompanyAction(companyId, reason);
      else result = await requestSupplementAction(companyId, reason);
      if (result.ok) {
        setDone(copy[mode].success);
        setMode(null);
      } else {
        setError(result.message);
      }
    });
  }

  const base =
    "flex h-11 items-center gap-1.5 rounded-lg px-5 text-body font-bold transition disabled:cursor-not-allowed disabled:opacity-40";
  const needsReason = mode === "reject" || mode === "supplement";

  return (
    <>
      <div
        className="flex items-center gap-2"
        title={enabled ? undefined : disabledReason}
      >
        <button
          type="button"
          disabled={!enabled}
          onClick={() => open("supplement")}
          className={`${base} border border-line bg-white text-foreground/85 hover:border-accent hover:text-accent`}
        >
          <EditIcon className="h-4 w-4" />
          보완 요청
        </button>
        <button
          type="button"
          disabled={!enabled}
          onClick={() => open("reject")}
          className={`${base} border border-line bg-white text-foreground/85 hover:border-up hover:text-up`}
        >
          반려
        </button>
        <button
          type="button"
          disabled={!enabled}
          onClick={() => open("approve")}
          className={`${base} bg-accent text-white shadow-[0_4px_12px_rgb(36_130_197/0.25)] hover:brightness-95`}
        >
          승인
        </button>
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
            aria-labelledby="decision-title"
            onClick={(event) => event.stopPropagation()}
            className="w-full max-w-[460px] rounded-2xl bg-white px-6 py-6 shadow-lift"
          >
            <h2 id="decision-title" className="text-title font-bold">
              {copy[mode].title}
            </h2>
            <p className="mt-1 text-small text-muted">{companyName}</p>

            {mode === "approve" && (
              <p className="mt-4 rounded-xl bg-brand-soft px-4 py-3 text-small">
                승인하면 이 기업의 담당자가 사업을 등록할 수 있으며 되돌릴 수
                없습니다. 증빙 검토 체크리스트가 모두 완료되어 있어야 합니다.
              </p>
            )}
            {needsReason && (
              <div className="mt-4 flex flex-col gap-1.5">
                <label
                  htmlFor="decision-reason"
                  className="text-small font-bold"
                >
                  {mode === "reject"
                    ? "반려 사유 (필수)"
                    : "보완 요청 사유 (필수)"}
                </label>
                <textarea
                  id="decision-reason"
                  ref={reasonRef}
                  value={reason}
                  maxLength={REASON_MAX}
                  onChange={(event) => setReason(event.target.value)}
                  rows={4}
                  placeholder={
                    mode === "reject"
                      ? "기업에 전달될 반려 사유를 입력하세요."
                      : "기업이 보완해야 할 내용을 구체적으로 입력하세요."
                  }
                  className="resize-none rounded-xl border border-line bg-[#f4f7fb] px-4 py-3 text-body outline-none transition focus:border-accent focus:bg-white focus:shadow-[0_0_0_3px_rgb(36_130_197/0.12)]"
                />
                <p className="text-right text-caption tabular-nums text-muted">
                  {reason.length} / {REASON_MAX}
                </p>
              </div>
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
                disabled={pending || (needsReason && reason.trim() === "")}
                className={`h-11 flex-1 rounded-xl text-body font-bold text-white transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-40 ${
                  mode === "reject" ? "bg-up" : "bg-accent"
                }`}
              >
                {pending ? "처리 중…" : copy[mode].confirm}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
