import { useState, useTransition } from "react";
import { formatWon } from "@/shared/lib/money";
import { Card } from "@/shared/ui/Card";
import { checkSubscriptionAction } from "../actions";
import {
  INVESTOR_TYPE_LABELS,
  type InvestorType,
  type SubscriptionCheckResult,
} from "../types";
import { FormField, inputClass } from "@/shared/ui/form";

const INVESTOR_TYPES: InvestorType[] = ["INDIVIDUAL", "CORPORATE"];

function digits(value: string): string {
  return value.replace(/[^0-9]/g, "").slice(0, 18);
}

/** MTS 청약 접수와 같은 서버 검증을 미리 돌려 본다. 실제 청약은 만들지 않는다. */
export function SubscriptionChecker({
  applicationId,
}: {
  applicationId: string;
}) {
  const [investorType, setInvestorType] = useState<InvestorType>("INDIVIDUAL");
  const [already, setAlready] = useState("0");
  const [requested, setRequested] = useState("");
  const [result, setResult] = useState<SubscriptionCheckResult | null>(null);
  const [pending, startTransition] = useTransition();

  function check() {
    setResult(null);
    startTransition(async () => {
      setResult(
        await checkSubscriptionAction(applicationId, {
          investorType,
          alreadySubscribedUnits: already || "0",
          requestedUnits: requested || "0",
        }),
      );
    });
  }

  return (
    <Card title="청약 검증 미리보기">
      <p className="mb-3 text-small text-muted">
        저장된 한도로 MTS 청약 접수 시 서버가 하는 검증을 그대로 실행합니다.
        실제 청약은 생성되지 않습니다.
      </p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          check();
        }}
        className="flex flex-col gap-3"
      >
        <fieldset className="flex flex-col gap-1.5">
          <legend className="mb-1.5 text-small font-bold">투자자 유형</legend>
          <div className="flex gap-2">
            {INVESTOR_TYPES.map((type) => (
              <label key={type} className="flex-1 cursor-pointer">
                <input
                  type="radio"
                  name="investor-type"
                  value={type}
                  checked={investorType === type}
                  onChange={() => {
                    setResult(null);
                    setInvestorType(type);
                  }}
                  className="peer sr-only"
                />
                <span className="flex h-10 items-center justify-center rounded-lg border border-line text-small font-bold text-foreground/70 transition peer-checked:border-accent peer-checked:bg-brand-soft peer-checked:text-accent peer-focus-visible:outline-2 peer-focus-visible:outline-brand">
                  {INVESTOR_TYPE_LABELS[type]}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="grid grid-cols-2 gap-3">
          <FormField id="check-already" label="기존 청약 좌수">
            <input
              id="check-already"
              inputMode="numeric"
              value={already}
              onChange={(event) => {
                setResult(null);
                setAlready(digits(event.target.value));
              }}
              className={`${inputClass} text-right tabular-nums`}
            />
          </FormField>
          <FormField id="check-requested" label="이번 청약 좌수">
            <input
              id="check-requested"
              inputMode="numeric"
              value={requested}
              onChange={(event) => {
                setResult(null);
                setRequested(digits(event.target.value));
              }}
              className={`${inputClass} text-right tabular-nums`}
            />
          </FormField>
        </div>
        <button
          type="submit"
          disabled={pending}
          className="h-11 rounded-xl border border-accent text-body font-bold text-accent transition hover:bg-brand-soft disabled:opacity-40"
        >
          {pending ? "검증 중…" : "검증하기"}
        </button>
      </form>

      {result && (
        <div
          role="status"
          className={`mt-3 rounded-xl px-4 py-3 text-small ${result.allowed ? "bg-emerald-50" : "bg-[#fdecee]"}`}
        >
          {result.allowed ? (
            <>
              <p className="font-bold text-emerald-700">청약 가능</p>
              <p className="mt-1 tabular-nums text-foreground/85">
                청약금액 {formatWon(result.amountWon)} · 남은 한도{" "}
                {formatWon(result.remainingWon)}
              </p>
            </>
          ) : (
            <>
              <p className="font-bold text-up">청약 거절 ({result.code})</p>
              <p className="mt-1 text-foreground/85">{result.reason}</p>
            </>
          )}
        </div>
      )}
    </Card>
  );
}
