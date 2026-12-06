import { useState } from "react";
import { formatKstDateTime, kstLocalInputToIso } from "@/shared/lib/datetime";
import {
  formatWon,
  formatWonInput,
  isValidWonAmount,
  toWonDigits,
} from "@/shared/lib/money";
import { createRoundAction } from "../actions";
import { type DistributionRound, type ReportStatus } from "../types";
import { InfoRows, panel } from "./common";

const inputClass =
  "h-11 w-full rounded-xl border border-line bg-[#f4f7fb] px-4 text-body font-normal outline-none transition focus:border-accent focus:bg-white";

function CalcForm({ reportId }: { reportId: string }) {
  const [recordAt, setRecordAt] = useState("");
  const [amount, setAmount] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const recordAtIso = kstLocalInputToIso(recordAt);
  const canSubmit = recordAtIso !== null && isValidWonAmount(amount);

  async function submit() {
    if (!recordAtIso || !canSubmit) return;
    setPending(true);
    setError(null);
    try {
      const result = await createRoundAction(reportId, recordAtIso, amount);
      if (!result.ok) setError(result.message);
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "분배금 산정 중 문제가 발생했습니다.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <form
      className="mt-3 flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <label className="flex flex-col gap-1.5 text-small font-bold">
        기준 시각 (한국 시간)
        <input
          type="datetime-local"
          value={recordAt}
          onChange={(event) => setRecordAt(event.target.value)}
          className={inputClass}
        />
      </label>
      <label className="flex flex-col gap-1.5 text-small font-bold">
        분배 재원 (원)
        <input
          type="text"
          inputMode="numeric"
          value={formatWonInput(amount)}
          onChange={(event) => setAmount(toWonDigits(event.target.value))}
          className={`${inputClass} text-right tabular-nums`}
        />
      </label>
      {error && (
        <p
          role="alert"
          className="rounded-xl bg-[#fdecee] px-4 py-2.5 text-small font-medium text-up"
        >
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={!canSubmit || pending}
        className="h-11 rounded-xl bg-accent text-body font-bold text-white transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-40"
      >
        {pending ? "산정 중…" : "분배금 산정"}
      </button>
    </form>
  );
}

function CalcResult({ round }: { round: DistributionRound }) {
  const noPayout = round.investorTotalWon === "0";
  return (
    <>
      <p className="mt-3 text-small font-bold">
        {noPayout ? "산정 완료 · 지급 대상 금액 없음" : "산정 완료"}
      </p>
      <div className="mt-3">
        <InfoRows
          rows={[
            [
              "기준 시각",
              `${formatKstDateTime(round.baseAt)} (${round.timezone})`,
            ],
            ["분배 재원", formatWon(round.fundsWon)],
            ["기업 귀속액", formatWon(round.companyWon)],
          ]}
        />
      </div>
    </>
  );
}

export function DistributionCalcCard({
  reportId,
  status,
  round,
}: {
  reportId: string;
  status: ReportStatus;
  round?: DistributionRound;
}) {
  let body;
  if (round) body = <CalcResult round={round} />;
  else if (status === "APPROVED") body = <CalcForm reportId={reportId} />;
  else
    body = (
      <p className="py-12 text-center text-small text-muted">
        {status === "REJECTED"
          ? "반려된 보고서는 분배금을 산정하지 않습니다."
          : "실적보고를 승인하면 분배금을 산정할 수 있습니다."}
      </p>
    );

  return (
    <section aria-label="분배금 산정" className={panel}>
      <h3 className="text-lead font-bold">분배금 산정</h3>
      {body}
    </section>
  );
}
