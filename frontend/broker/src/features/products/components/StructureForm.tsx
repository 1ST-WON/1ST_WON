import { useState, useTransition } from "react";
import {
  FULL_BP,
  bpToPercentInput,
  formatBp,
  percentInputToBp,
} from "@/shared/lib/percent";
import { Card } from "@/shared/ui/Card";
import { saveJointVentureStructureAction } from "../actions";
import {
  DISTRIBUTION_BASES,
  DISTRIBUTION_BASIS_LABELS,
  SETTLEMENT_CYCLES,
  SETTLEMENT_CYCLE_LABELS,
  type DistributionBasis,
  type JointVentureStructure,
  type SettlementCycle,
} from "../types";
import {
  FormField,
  FormMessage,
  inputClass,
  primaryButtonClass,
} from "@/shared/ui/form";

const DESCRIPTION_MAX = 500;

interface StructureFormProps {
  applicationId: string;
  companyName: string;
  initial?: JointVentureStructure;
  locked?: boolean;
}

function sanitizePercent(value: string): string {
  return value.replace(/[^0-9.]/g, "").slice(0, 6);
}

export function StructureForm({
  applicationId,
  companyName,
  initial,
  locked = false,
}: StructureFormProps) {
  const [operator, setOperator] = useState(initial?.operator ?? companyName);
  const [basis, setBasis] = useState<DistributionBasis | "">(
    initial?.distributionBasis ?? "",
  );
  const [cycle, setCycle] = useState<SettlementCycle | "">(
    initial?.settlementCycle ?? "",
  );
  const [company, setCompany] = useState(
    initial ? bpToPercentInput(initial.companyShareBp) : "",
  );
  const [investor, setInvestor] = useState(
    initial ? bpToPercentInput(initial.investorShareBp) : "",
  );
  const [description, setDescription] = useState(initial?.description ?? "");
  const [jointBusiness, setJointBusiness] = useState(Boolean(initial));
  const [profitAttribution, setProfitAttribution] = useState(Boolean(initial));
  const [message, setMessage] = useState<{
    tone: "error" | "success";
    text: string;
  } | null>(null);
  const [pending, startTransition] = useTransition();

  const companyBp = percentInputToBp(company);
  const investorBp = percentInputToBp(investor);
  const sumBp =
    companyBp !== null && investorBp !== null
      ? BigInt(companyBp) + BigInt(investorBp)
      : null;
  const sumOk = sumBp === BigInt(FULL_BP);
  const formatOk = companyBp !== null && investorBp !== null;
  const canSave =
    !pending &&
    operator.trim() !== "" &&
    basis !== "" &&
    cycle !== "" &&
    formatOk &&
    sumOk &&
    jointBusiness &&
    profitAttribution;

  function touch() {
    setMessage(null);
  }

  /** 한쪽 몫을 입력하면 다른 쪽에 100%의 나머지를 채워 준다. 직접 고칠 수도 있다. */
  function fillComplement(value: string, setOther: (value: string) => void) {
    const bp = percentInputToBp(value);
    if (bp !== null)
      setOther(bpToPercentInput((BigInt(FULL_BP) - BigInt(bp)).toString()));
  }

  function save() {
    if (basis === "" || cycle === "") return;
    setMessage(null);
    startTransition(async () => {
      const result = await saveJointVentureStructureAction(applicationId, {
        operator,
        distributionBasis: basis,
        settlementCycle: cycle,
        companySharePercent: company,
        investorSharePercent: investor,
        description,
        confirmsJointBusiness: jointBusiness,
        confirmsProfitAttribution: profitAttribution,
      });
      setMessage(
        result.ok
          ? { tone: "success", text: "공동사업 구조를 저장했습니다." }
          : { tone: "error", text: result.message },
      );
    });
  }

  return (
    <Card title="공동사업 구조 입력">
      <fieldset disabled={pending || locked} className="flex flex-col gap-4">
        <div className="grid gap-4 md:grid-cols-3">
          <FormField id="jv-operator" label="사업 수행 주체 (필수)">
            <input
              id="jv-operator"
              value={operator}
              maxLength={50}
              onChange={(event) => {
                touch();
                setOperator(event.target.value);
              }}
              className={inputClass}
            />
          </FormField>
          <FormField id="jv-basis" label="수익배분 기준 (필수)">
            <select
              id="jv-basis"
              value={basis}
              onChange={(event) => {
                touch();
                setBasis(event.target.value as DistributionBasis);
              }}
              className={inputClass}
            >
              <option value="" disabled>
                선택하세요
              </option>
              {DISTRIBUTION_BASES.map((value) => (
                <option key={value} value={value}>
                  {DISTRIBUTION_BASIS_LABELS[value]}
                </option>
              ))}
            </select>
          </FormField>
          <FormField id="jv-cycle" label="정산 주기 (필수)">
            <select
              id="jv-cycle"
              value={cycle}
              onChange={(event) => {
                touch();
                setCycle(event.target.value as SettlementCycle);
              }}
              className={inputClass}
            >
              <option value="" disabled>
                선택하세요
              </option>
              {SETTLEMENT_CYCLES.map((value) => (
                <option key={value} value={value}>
                  {SETTLEMENT_CYCLE_LABELS[value]}
                </option>
              ))}
            </select>
          </FormField>
        </div>

        <div className="rounded-xl border border-line px-4 py-4">
          <p className="text-small font-bold">수익배분 비율 (필수)</p>
          <p className="mt-0.5 text-caption text-muted">
            투자계약증권은 주식이 아니므로 지분율이 아닌 수익배분 비율로
            정합니다. 소수점 둘째 자리까지 입력할 수 있습니다.
          </p>
          <div className="mt-3 grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
            <FormField id="jv-company" label="기업 몫 (%)">
              <input
                id="jv-company"
                inputMode="decimal"
                value={company}
                onChange={(event) => {
                  touch();
                  const value = sanitizePercent(event.target.value);
                  setCompany(value);
                  fillComplement(value, setInvestor);
                }}
                className={`${inputClass} text-right tabular-nums`}
              />
            </FormField>
            <FormField id="jv-investor" label="투자자 몫 (%)">
              <input
                id="jv-investor"
                inputMode="decimal"
                value={investor}
                onChange={(event) => {
                  touch();
                  const value = sanitizePercent(event.target.value);
                  setInvestor(value);
                  fillComplement(value, setCompany);
                }}
                className={`${inputClass} text-right tabular-nums`}
              />
            </FormField>
            <div
              aria-live="polite"
              className={`flex h-11 items-center justify-center rounded-xl px-4 text-small font-bold tabular-nums ${
                sumBp === null
                  ? "bg-[#eef1f5] text-foreground/60"
                  : sumOk
                    ? "bg-emerald-50 text-emerald-700"
                    : "bg-[#fdecee] text-up"
              }`}
            >
              합계 {sumBp === null ? "—" : formatBp(sumBp.toString())}
            </div>
          </div>
          {(company !== "" || investor !== "") && !formatOk && (
            <p className="mt-2 text-caption font-medium text-up">
              0~100 사이, 소수점 둘째 자리까지 입력해 주세요.
            </p>
          )}
          {formatOk && !sumOk && (
            <p className="mt-2 text-caption font-medium text-up">
              기업 몫과 투자자 몫의 합계가 100%여야 저장할 수 있습니다.
            </p>
          )}
        </div>

        <FormField id="jv-description" label="배분 방식 설명">
          <textarea
            id="jv-description"
            rows={3}
            maxLength={DESCRIPTION_MAX}
            value={description}
            onChange={(event) => {
              touch();
              setDescription(event.target.value);
            }}
            placeholder="예: 제품 판매 매출의 30%를 분기마다 투자자에게 배분하고, 손실도 같은 비율로 귀속됩니다."
            className="w-full resize-none rounded-xl border border-line bg-[#f4f7fb] px-4 py-3 text-body outline-none transition focus:border-accent focus:bg-white focus:shadow-[0_0_0_3px_rgb(36_130_197/0.12)]"
          />
        </FormField>

        <div className="flex flex-col gap-2 rounded-xl bg-[#f1f5fb] px-4 py-3">
          <p className="text-small font-bold">투자계약증권 요건 확인 (필수)</p>
          {[
            {
              id: "jv-joint",
              checked: jointBusiness,
              set: setJointBusiness,
              label:
                "공동사업: 기업이 사업을 수행하고 투자자는 그 결과에 따라 수익을 받습니다.",
            },
            {
              id: "jv-profit",
              checked: profitAttribution,
              set: setProfitAttribution,
              label:
                "손익 귀속: 사업의 이익과 손실이 수익배분 비율에 따라 투자자에게 귀속됩니다.",
            },
          ].map((item) => (
            <label
              key={item.id}
              htmlFor={item.id}
              className="flex cursor-pointer items-start gap-2.5 text-small"
            >
              <input
                id={item.id}
                type="checkbox"
                checked={item.checked}
                onChange={(event) => {
                  touch();
                  item.set(event.target.checked);
                }}
                className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--color-accent)]"
              />
              {item.label}
            </label>
          ))}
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
          {pending ? "저장 중…" : "공동사업 구조 저장"}
        </button>
      </div>
    </Card>
  );
}
