import { useState, useTransition } from "react";
import {
  compareWon,
  formatUnits,
  formatWon,
  formatWonInput,
  maxUnitsWithin,
  toWonDigits,
} from "@/shared/lib/money";
import { Card } from "@/shared/ui/Card";
import { saveSubscriptionLimitAction } from "../actions";
import {
  FormField,
  FormMessage,
  inputClass,
  primaryButtonClass,
} from "@/shared/ui/form";

const BASIS_MAX = 200;
const EXAMPLE_BASIS =
  "표준 예시 적용: 3,000만 원과 발행금액의 5% 중 작은 금액 (투자계약증권 적용 여부 확인 필요)";

interface LimitFormProps {
  applicationId: string;
  totalAmountWon: string;
  unitPriceWon: string;
  exampleLimitWon: string;
  initial?: { perInvestorLimitWon: string; basis: string };
  locked?: boolean;
}

export function LimitForm({
  applicationId,
  totalAmountWon,
  unitPriceWon,
  exampleLimitWon,
  initial,
  locked = false,
}: LimitFormProps) {
  const [limit, setLimit] = useState(initial?.perInvestorLimitWon ?? "");
  const [basis, setBasis] = useState(initial?.basis ?? "");
  const [message, setMessage] = useState<{
    tone: "error" | "success";
    text: string;
  } | null>(null);
  const [pending, startTransition] = useTransition();

  const limitError =
    limit === ""
      ? null
      : compareWon(limit, unitPriceWon) < 0
        ? `1좌 금액(${formatWon(unitPriceWon)}) 이상이어야 합니다.`
        : compareWon(limit, totalAmountWon) > 0
          ? `모집총액(${formatWon(totalAmountWon)})을 넘을 수 없습니다.`
          : null;
  const maxUnits =
    limit && !limitError ? maxUnitsWithin(limit, unitPriceWon) : null;
  const canSave =
    !pending && limit !== "" && !limitError && basis.trim() !== "";

  function save() {
    setMessage(null);
    startTransition(async () => {
      const result = await saveSubscriptionLimitAction(applicationId, {
        perInvestorLimitWon: limit,
        basis,
      });
      setMessage(
        result.ok
          ? { tone: "success", text: "청약한도를 저장했습니다." }
          : { tone: "error", text: result.message },
      );
    });
  }

  return (
    <Card title="일반투자자 1인당 청약한도">
      <fieldset disabled={pending || locked} className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#f1f5fb] px-4 py-3">
          <div>
            <p className="text-small text-muted">
              표준 예시 (3,000만 원과 발행금액 5% 중 작은 금액)
            </p>
            <p className="text-lead font-bold tabular-nums">
              {formatWon(exampleLimitWon)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setMessage(null);
              setLimit(exampleLimitWon);
              setBasis(EXAMPLE_BASIS);
            }}
            className="h-9 rounded-lg border border-line bg-white px-3 text-small font-bold text-foreground/80 transition hover:border-accent hover:text-accent"
          >
            예시값 적용
          </button>
        </div>

        <FormField
          id="limit-amount"
          label="1인당 청약한도 (원, 필수)"
          error={limitError}
          hint={
            maxUnits
              ? `1인당 최대 ${formatUnits(maxUnits)}까지 청약할 수 있습니다.`
              : "상품별 설정값입니다."
          }
        >
          <input
            id="limit-amount"
            inputMode="numeric"
            autoComplete="off"
            value={formatWonInput(limit)}
            onChange={(event) => {
              setMessage(null);
              setLimit(toWonDigits(event.target.value).slice(0, 18));
            }}
            className={`${inputClass} text-right tabular-nums`}
          />
        </FormField>

        <FormField id="limit-basis" label="설정 근거 (필수)">
          <textarea
            id="limit-basis"
            rows={2}
            maxLength={BASIS_MAX}
            value={basis}
            onChange={(event) => {
              setMessage(null);
              setBasis(event.target.value);
            }}
            placeholder="한도를 정한 근거를 입력하세요. 예: 내부 투자자 보호 기준"
            className="w-full resize-none rounded-xl border border-line bg-[#f4f7fb] px-4 py-3 text-body outline-none transition focus:border-accent focus:bg-white focus:shadow-[0_0_0_3px_rgb(36_130_197/0.12)]"
          />
        </FormField>

        <div className="rounded-xl border border-line px-4 py-3 text-small">
          <span className="text-muted">청약 대상</span>
          <span className="ml-3 font-bold">개인 일반투자자</span>
          <span className="ml-2 text-muted">
            · 법인 투자자는 서비스 대상이 아닙니다 (가입 단계에서 개인만 허용,
            MTS-001)
          </span>
        </div>
      </fieldset>

      <div className="mt-5 flex flex-wrap items-center justify-end gap-3 border-t border-line pt-4">
        <div className="mr-auto min-w-0">
          <FormMessage message={message} />
        </div>
        <button
          type="button"
          disabled={!canSave || locked}
          onClick={save}
          className={primaryButtonClass}
        >
          {pending ? "저장 중…" : "청약한도 저장"}
        </button>
      </div>
    </Card>
  );
}
