import { useState, useTransition } from "react";
import {
  amountForUnits,
  formatUnits,
  formatWon,
  formatWonInput,
  toWonDigits,
} from "@/shared/lib/money";
import { Card } from "@/shared/ui/Card";
import { saveOfferingTermsAction } from "../actions";
import {
  MIN_SUCCESS_RATE_RANGE,
  isValidSuccessRate,
  previewTerms,
} from "../rules";
import {
  FormField,
  FormMessage,
  inputClass,
  primaryButtonClass,
} from "@/shared/ui/form";

interface TermsFormProps {
  applicationId: string;
  proposal: {
    totalAmountWon: string;
    unitPriceWon: string;
    minSuccessRatePercent: string;
  };
  initial: {
    totalAmountWon: string;
    unitPriceWon: string;
    minSuccessRatePercent: string;
  };
  locked: boolean;
  confirmed: boolean;
}

export function TermsForm({
  applicationId,
  proposal,
  initial,
  locked,
  confirmed,
}: TermsFormProps) {
  const [total, setTotal] = useState(initial.totalAmountWon);
  const [unitPrice, setUnitPrice] = useState(initial.unitPriceWon);
  const [rate, setRate] = useState(initial.minSuccessRatePercent);
  const [message, setMessage] = useState<{
    tone: "error" | "success";
    text: string;
  } | null>(null);
  const [pending, startTransition] = useTransition();

  const { units, minUnits } = previewTerms(total, unitPrice, rate);
  const differsFromProposal =
    total !== proposal.totalAmountWon ||
    unitPrice !== proposal.unitPriceWon ||
    rate !== proposal.minSuccessRatePercent;
  const rateError =
    rate !== "" && !isValidSuccessRate(rate)
      ? "시연 정책에 따라 100%만 입력할 수 있습니다."
      : null;
  const divisionError =
    total && unitPrice && units === null
      ? "모집총액이 1좌 금액으로 나누어떨어지지 않습니다."
      : null;
  const canSave =
    !locked &&
    !pending &&
    units !== null &&
    minUnits !== null &&
    !differsFromProposal;

  function edit(setter: (value: string) => void, value: string) {
    setMessage(null);
    setter(value);
  }

  function save() {
    if (!units || !minUnits) return;
    setMessage(null);
    startTransition(async () => {
      const result = await saveOfferingTermsAction(applicationId, {
        totalAmountWon: total,
        unitPriceWon: unitPrice,
        units,
        minSuccessRatePercent: rate,
        minUnits,
      });
      setMessage(
        result.ok
          ? { tone: "success", text: "발행 조건을 확정했습니다." }
          : { tone: "error", text: result.message },
      );
    });
  }

  return (
    <Card title="발행 조건 입력">
      <fieldset
        disabled={locked || pending}
        className="grid gap-4 md:grid-cols-3"
      >
        <FormField
          id="terms-total"
          label="모집총액 (원)"
          hint={`기업 제안 ${formatWon(proposal.totalAmountWon)}`}
          error={divisionError}
        >
          <input
            id="terms-total"
            inputMode="numeric"
            autoComplete="off"
            value={formatWonInput(total)}
            onChange={(event) =>
              edit(setTotal, toWonDigits(event.target.value).slice(0, 18))
            }
            className={`${inputClass} text-right tabular-nums`}
          />
        </FormField>
        <FormField
          id="terms-unit"
          label="1좌 금액 (원)"
          hint={`기업 제안 ${formatWon(proposal.unitPriceWon)}`}
        >
          <input
            id="terms-unit"
            inputMode="numeric"
            autoComplete="off"
            value={formatWonInput(unitPrice)}
            onChange={(event) =>
              edit(setUnitPrice, toWonDigits(event.target.value).slice(0, 18))
            }
            className={`${inputClass} text-right tabular-nums`}
          />
        </FormField>
        <FormField
          id="terms-rate"
          label="최소 성립 비율 (%)"
          hint={`기업 제안 ${proposal.minSuccessRatePercent}% · 허용 범위 ${MIN_SUCCESS_RATE_RANGE.min}~${MIN_SUCCESS_RATE_RANGE.max}%`}
          error={rateError}
        >
          <input
            id="terms-rate"
            inputMode="numeric"
            autoComplete="off"
            value={rate}
            onChange={(event) =>
              edit(
                setRate,
                event.target.value.replace(/[^0-9]/g, "").slice(0, 3),
              )
            }
            className={`${inputClass} text-right tabular-nums`}
          />
        </FormField>
      </fieldset>

      <div className="mt-5 grid gap-3 sm:grid-cols-3">
        {[
          {
            label: "모집 좌수 (자동 계산)",
            value: units ? formatUnits(units) : "—",
            hint: "모집총액 ÷ 1좌 금액",
          },
          {
            label: "최소 성립 좌수 (자동 계산)",
            value: minUnits ? formatUnits(minUnits) : "—",
            hint: "모집 좌수 × 비율, 올림",
          },
          {
            label: "최소 성립 금액",
            value:
              minUnits && unitPrice
                ? formatWon(amountForUnits(minUnits, unitPrice))
                : "—",
            hint: "최소 성립 좌수 × 1좌 금액",
          },
        ].map((item) => (
          <div key={item.label} className="rounded-xl bg-[#f1f5fb] px-4 py-3">
            <p className="text-small text-muted">{item.label}</p>
            <p className="mt-1 text-lead font-bold tabular-nums">
              {item.value}
            </p>
            <p className="mt-0.5 text-caption text-muted">{item.hint}</p>
          </div>
        ))}
      </div>

      {differsFromProposal && !locked && (
        <p
          role="alert"
          className="mt-4 rounded-xl bg-[#fdecee] px-4 py-2.5 text-small font-medium text-up"
        >
          기업 제안값과 다른 값은 저장할 수 없습니다. 조정이 필요하면 기업에
          보완 요청 후 재제안을 받아 주세요.
        </p>
      )}

      <div className="mt-5 flex flex-wrap items-center justify-end gap-3 border-t border-line pt-4">
        <div className="mr-auto min-w-0">
          <FormMessage message={message} />
        </div>
        {differsFromProposal && !locked && (
          <button
            type="button"
            onClick={() => {
              setTotal(proposal.totalAmountWon);
              setUnitPrice(proposal.unitPriceWon);
              setRate(proposal.minSuccessRatePercent);
              setMessage(null);
            }}
            className="h-11 rounded-xl border border-line px-5 text-body font-bold text-foreground/80 transition hover:border-accent hover:text-accent"
          >
            제안값으로 되돌리기
          </button>
        )}
        <button
          type="button"
          disabled={!canSave}
          onClick={save}
          className={primaryButtonClass}
        >
          {pending ? "저장 중…" : confirmed ? "다시 확정" : "발행 조건 확정"}
        </button>
      </div>
    </Card>
  );
}
