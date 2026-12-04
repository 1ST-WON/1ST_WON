import { useEffect, useState, useTransition } from "react";
import {
  commitSettlementAction,
  finalizeTransferAction,
  prepareSettlementAction,
  releaseHoldAction,
  requestTransferAction,
} from "../actions";
import type { Variant } from "../tabs";
import type { ActionResult, SettlementStatus } from "../types";

type StepKey = "prepare" | "request" | "finalize" | "commit" | "release";

interface StepCopy {
  label: string;
  title: string;
  body: string;
  confirm: string;
  run: (tradeId: string) => Promise<ActionResult>;
}

const COPY: Record<StepKey, StepCopy> = {
  prepare: {
    label: "결제 준비",
    title: "결제를 준비할까요?",
    body: "체결 대금과 편도 수수료를 확정하고, 매수 계좌의 재원 예약과 매도 계좌의 수량 예약을 확인합니다.",
    confirm: "결제 준비",
    run: prepareSettlementAction,
  },
  request: {
    label: "권리이전 요청",
    title: "권리이전을 요청할까요?",
    body: "이전 직전 확인(계좌·기관·주소 매핑, 적격성, 동결, 잔고, 종목 정지, Compliance, allowance)을 거쳐 Sepolia ERC-3643 이전을 요청합니다. 하나라도 틀리면 보류됩니다.",
    confirm: "이전 요청",
    run: requestTransferAction,
  },
  finalize: {
    label: "온체인 확정 확인",
    title: "온체인 확정 증빙을 확인할까요?",
    body: "성공 영수증, finalized 블록, Transfer 로그(토큰 주소·송수신 주소·좌수), (chainId, txHash, logIndex) 중복 여부를 이 체결 기준으로 검증합니다.",
    confirm: "증빙 확인",
    run: finalizeTransferAction,
  },
  commit: {
    label: "결제·계좌부 반영",
    title: "결제와 계좌부를 반영할까요?",
    body: "매수 원화 차감, 매도 대금 지급, 수수료, 양 계좌부, 예약 소진, 업무 확정을 한 번에 기록합니다. 중간에 실패하면 모두 되돌리고 보류합니다.",
    confirm: "반영",
    run: commitSettlementAction,
  },
  release: {
    label: "보류 해제",
    title: "보류를 해제할까요?",
    body: "보류가 걸리기 전 단계로 돌려 다시 처리할 수 있게 합니다. 재원·수량 예약은 그대로 유지됩니다.",
    confirm: "보류 해제",
    run: releaseHoldAction,
  },
};

interface Plan {
  primary?: { key: StepKey; enabled: boolean; hint?: string };
}

/** 화면과 상태에 따라 지금 눌러야 할 버튼 하나를 정한다. */
function planFor(variant: Variant, status: SettlementStatus): Plan {
  const noPay =
    "온체인 확정 전에는 대금을 지급하거나 계좌부를 바꿀 수 없습니다.";
  if (status === "SETTLED" || status === "ON_HOLD") return {};
  if (variant === "payment") {
    if (status === "PENDING")
      return { primary: { key: "prepare", enabled: true } };
    if (status === "FINALIZED")
      return { primary: { key: "commit", enabled: true } };
    return {
      primary: {
        key: "commit",
        enabled: false,
        hint:
          status === "READY"
            ? `${noPay} 권리이전은 「권리이전·계좌부 반영」 화면에서 요청합니다.`
            : noPay,
      },
    };
  }
  if (status === "PENDING")
    return {
      primary: {
        key: "request",
        enabled: false,
        hint: "결제 준비가 끝나야 권리이전을 요청할 수 있습니다.",
      },
    };
  if (status === "READY") return { primary: { key: "request", enabled: true } };
  if (status === "TRANSFERRING")
    return { primary: { key: "finalize", enabled: true } };
  return { primary: { key: "commit", enabled: true } };
}

export function StepActions({
  tradeId,
  status,
  variant,
}: {
  tradeId: string;
  status: SettlementStatus;
  variant: Variant;
}) {
  const [mode, setMode] = useState<StepKey | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const plan = planFor(variant, status);

  useEffect(() => {
    if (!mode) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMode(null);
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [mode]);

  function submit() {
    if (!mode) return;
    setError(null);
    startTransition(async () => {
      const result = await COPY[mode].run(tradeId);
      if (result.ok) {
        setMessage(`${COPY[mode].label}을(를) 처리했습니다.`);
        setMode(null);
      } else {
        // 보류가 걸린 경우에도 화면은 이미 새 상태로 바뀐다.
        setError(result.message);
        if (result.message.startsWith("보류 처리되었습니다")) {
          setMessage(result.message);
          setMode(null);
        }
      }
    });
  }

  const base =
    "flex h-10 items-center gap-2 rounded-lg px-4 text-small font-bold transition disabled:cursor-not-allowed disabled:opacity-40";

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {status === "ON_HOLD" && (
          <button
            type="button"
            onClick={() => {
              setError(null);
              setMode("release");
            }}
            className={`${base} border border-up bg-white text-up hover:bg-[#fdecee]`}
          >
            보류 해제
          </button>
        )}
        {plan.primary && (
          <button
            type="button"
            disabled={!plan.primary.enabled}
            title={plan.primary.enabled ? undefined : plan.primary.hint}
            onClick={() => {
              if (!plan.primary) return;
              setError(null);
              setMode(plan.primary.key);
            }}
            className={`${base} bg-accent text-white shadow-[0_4px_12px_rgb(36_130_197/0.25)] hover:brightness-95`}
          >
            {COPY[plan.primary.key].label}
          </button>
        )}
        {status === "SETTLED" && (
          <span className="text-small font-bold text-emerald-600">
            결제·계좌부 반영 완료
          </span>
        )}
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

      {mode && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4"
          onClick={() => setMode(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="settle-dialog-title"
            onClick={(event) => event.stopPropagation()}
            className="w-full max-w-[480px] rounded-2xl bg-white px-6 py-6 shadow-lift"
          >
            <h2 id="settle-dialog-title" className="text-title font-bold">
              {COPY[mode].title}
            </h2>
            <p className="mt-1 text-small tabular-nums text-muted">{tradeId}</p>
            <p className="mt-4 rounded-xl bg-brand-soft px-4 py-3 text-small">
              {COPY[mode].body}
            </p>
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
                disabled={pending}
                className="h-11 flex-1 rounded-xl bg-accent text-body font-bold text-white transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {pending ? "처리 중…" : COPY[mode].confirm}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
