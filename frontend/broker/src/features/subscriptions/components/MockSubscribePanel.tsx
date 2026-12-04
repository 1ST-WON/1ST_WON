import { useState, useTransition } from "react";
import { amountForUnits, formatWon } from "@/shared/lib/money";
import { Card } from "@/shared/ui/Card";
import { FormField, FormMessage, inputClass } from "@/shared/ui/form";
import { mockSubscribeAction } from "../actions";

function newKey() {
  return crypto.randomUUID();
}

/** MTS 연동 전 시연용 모의 청약. 실제 청약은 POST /api/v1/products/{id}/subscriptions로 들어온다. */
export function MockSubscribePanel({
  applicationId,
  unitPriceWon,
  limitUnits,
}: {
  applicationId: string;
  unitPriceWon: string;
  limitUnits: string;
}) {
  const [investorId, setInvestorId] = useState("INV-DEMO01");
  const [investorName, setInvestorName] = useState("홍*동");
  const [corporate, setCorporate] = useState(false);
  const [units, setUnits] = useState("10");
  // 화면을 열 때 키를 만들고, 성공하면 새 키로 바꾼다(Code Convention: 멱등성).
  const [idempotencyKey, setIdempotencyKey] = useState(newKey);
  const [message, setMessage] = useState<{
    tone: "error" | "success";
    text: string;
  } | null>(null);
  const [pending, startTransition] = useTransition();

  function submit() {
    setMessage(null);
    startTransition(async () => {
      const result = await mockSubscribeAction(applicationId, {
        investorId,
        investorName,
        investorType: corporate ? "CORPORATE" : "INDIVIDUAL",
        units,
        idempotencyKey,
      });
      if (result.ok) {
        setIdempotencyKey(newKey());
        setMessage({
          tone: "success",
          text: `${units}좌 청약이 접수되었습니다.`,
        });
      } else {
        setMessage({ tone: "error", text: result.message });
      }
    });
  }

  const amount = /^[1-9][0-9]*$/.test(units)
    ? formatWon(amountForUnits(units, unitPriceWon))
    : "—";

  return (
    <Card
      title="청약 시연"
      action={
        <span className="rounded-full bg-[#fff1d6] px-2.5 py-0.5 text-caption font-bold text-[#8a5a00]">
          시연용
        </span>
      }
      className="border-dashed border-[#e8c98a]"
    >
      <p className="mb-3 text-small text-muted">
        MTS 청약과 같은 서버 검증(기간·한도·투자자 유형·중복 요청)을 거쳐
        접수됩니다. 1인당 최대 {limitUnits}좌.
      </p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
        className="flex flex-col gap-3"
      >
        <fieldset disabled={pending} className="grid grid-cols-2 gap-3">
          <FormField id="mock-investor" label="투자자 ID">
            <input
              id="mock-investor"
              value={investorId}
              onChange={(event) => setInvestorId(event.target.value)}
              className={inputClass}
            />
          </FormField>
          <FormField id="mock-name" label="이름(마스킹)">
            <input
              id="mock-name"
              value={investorName}
              onChange={(event) => setInvestorName(event.target.value)}
              className={inputClass}
            />
          </FormField>
          <FormField
            id="mock-units"
            label="청약 좌수"
            hint={`청약금액 ${amount}`}
          >
            <input
              id="mock-units"
              inputMode="numeric"
              value={units}
              onChange={(event) =>
                setUnits(event.target.value.replace(/[^0-9]/g, "").slice(0, 12))
              }
              className={`${inputClass} text-right tabular-nums`}
            />
          </FormField>
          <label className="mt-7 flex cursor-pointer items-center gap-2 text-small">
            <input
              type="checkbox"
              checked={corporate}
              onChange={(event) => setCorporate(event.target.checked)}
              className="h-4 w-4 accent-[var(--color-accent)]"
            />
            법인 투자자로 시도
          </label>
        </fieldset>
        <FormMessage message={message} />
        <button
          type="submit"
          disabled={pending}
          className="h-11 rounded-xl bg-[#8a5a00] text-body font-bold text-white transition hover:brightness-110 disabled:opacity-40"
        >
          {pending ? "접수 중…" : "청약 넣기"}
        </button>
      </form>
    </Card>
  );
}
