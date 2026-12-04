import { useState, useTransition } from "react";
import { Card } from "@/shared/ui/Card";
import { AlertCircleIcon } from "@/shared/ui/icons";
import { approveIpValuationAction, returnIpValuationAction } from "../actions";
import type { ActionResult } from "../types";

const REASON_MAX = 500;

interface IpValuationDecisionProps {
  applicationId: string;
  canDecide: boolean;
  isRegistrant: boolean;
  registeredBy?: string;
}

type Mode = "idle" | "confirm-approve" | "return";

export function IpValuationDecision({
  applicationId,
  canDecide,
  isRegistrant,
  registeredBy,
}: IpValuationDecisionProps) {
  const [mode, setMode] = useState<Mode>("idle");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function run(action: () => Promise<ActionResult>) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (!result.ok) setError(result.message);
    });
  }

  const blockedReason = !canDecide
    ? "평가 결과 승인·반려는 심사 책임자만 할 수 있습니다."
    : isRegistrant
      ? `등록한 사람(${registeredBy})은 승인할 수 없습니다. 다른 심사 책임자가 처리해야 합니다.`
      : null;

  return (
    <Card title="평가 결과 승인">
      {blockedReason ? (
        <p className="flex items-start gap-2 rounded-xl bg-[#f1f5fb] px-4 py-3 text-small text-foreground/80">
          <AlertCircleIcon className="mt-0.5 h-4 w-4 shrink-0 text-muted" />
          {blockedReason}
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          {error && (
            <p
              role="alert"
              className="rounded-xl bg-[#fdecee] px-4 py-2.5 text-small font-medium text-up"
            >
              {error}
            </p>
          )}

          {mode === "idle" && (
            <>
              <p className="text-small text-muted">
                평가서 원본과 입력값을 대조한 뒤 승인하세요. 승인된 결과만 상품
                설정에서 참조할 수 있습니다.
              </p>
              <button
                type="button"
                onClick={() => setMode("confirm-approve")}
                className="h-11 w-full rounded-xl bg-accent text-body font-bold text-white shadow-[0_4px_12px_rgb(36_130_197/0.25)] transition hover:brightness-95"
              >
                승인
              </button>
              <button
                type="button"
                onClick={() => {
                  setReason("");
                  setMode("return");
                }}
                className="h-11 w-full rounded-xl border border-[#f3c4c9] text-body font-bold text-up transition hover:bg-[#fdecee]"
              >
                반려
              </button>
            </>
          )}

          {mode === "confirm-approve" && (
            <div className="flex flex-col gap-3 rounded-xl border border-accent/30 bg-brand-soft px-4 py-3">
              <p className="text-body font-medium">
                평가 결과를 승인할까요? 승인 후에는 되돌릴 수 없습니다.
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setMode("idle")}
                  className="h-11 flex-1 rounded-xl border border-line bg-white text-body font-bold text-foreground/80 transition hover:border-accent hover:text-accent"
                >
                  취소
                </button>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() =>
                    run(() => approveIpValuationAction(applicationId))
                  }
                  className="h-11 flex-1 rounded-xl bg-accent text-body font-bold text-white transition hover:brightness-95 disabled:opacity-40"
                >
                  {pending ? "처리 중…" : "승인 확정"}
                </button>
              </div>
            </div>
          )}

          {mode === "return" && (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                run(() => returnIpValuationAction(applicationId, reason));
              }}
              className="flex flex-col gap-2"
            >
              <label
                htmlFor="ipv-return-reason"
                className="text-small font-bold"
              >
                반려 사유 (필수)
              </label>
              <textarea
                id="ipv-return-reason"
                value={reason}
                rows={4}
                maxLength={REASON_MAX}
                onChange={(event) => setReason(event.target.value)}
                placeholder="외부 평가기관에 전달할 반려 사유를 입력하세요."
                className="resize-none rounded-xl border border-line bg-[#f4f7fb] px-4 py-3 text-body outline-none transition focus:border-accent focus:bg-white focus:shadow-[0_0_0_3px_rgb(36_130_197/0.12)]"
              />
              <p className="text-right text-caption tabular-nums text-muted">
                {reason.length} / {REASON_MAX}
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setMode("idle")}
                  className="h-11 flex-1 rounded-xl border border-line text-body font-bold text-foreground/80 transition hover:border-accent hover:text-accent"
                >
                  취소
                </button>
                <button
                  type="submit"
                  disabled={pending || reason.trim() === ""}
                  className="h-11 flex-1 rounded-xl bg-up text-body font-bold text-white transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {pending ? "처리 중…" : "반려 확정"}
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </Card>
  );
}
