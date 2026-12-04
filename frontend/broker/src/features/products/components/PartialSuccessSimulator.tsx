import { useState } from "react";
import { formatUnits } from "@/shared/lib/money";
import { formatBp } from "@/shared/lib/percent";
import { Card } from "@/shared/ui/Card";
import { scaledShares } from "../rules";
import { FormField, inputClass } from "@/shared/ui/form";

interface PartialSuccessSimulatorProps {
  units: string;
  minUnits: string;
  investorShareBp: string;
  companyShareBp: string;
}

/** SEC-013 부분 성립 시 투자자 몫 비례 축소를 미리 보여 준다. 계산은 rules.ts와 같다. */
export function PartialSuccessSimulator({
  units,
  minUnits,
  investorShareBp,
  companyShareBp,
}: PartialSuccessSimulatorProps) {
  const [issued, setIssued] = useState(minUnits);

  const issuedValid =
    /^[0-9]+$/.test(issued) &&
    BigInt(issued) >= BigInt(minUnits) &&
    BigInt(issued) <= BigInt(units);
  const scaled = issuedValid
    ? scaledShares(investorShareBp, issued, units)
    : null;

  return (
    <Card title="부분 성립 시 배분 비율">
      <p className="mb-3 text-small text-muted">
        모집 좌수보다 적게 발행되면 투자자 몫은 설계 비율 × (실제 발행 좌수 ÷
        모집 좌수)로 줄고, 나머지는 기업 몫이 됩니다.
      </p>
      <FormField
        id="sim-issued"
        label="실제 발행 좌수"
        hint={`최소 성립 ${formatUnits(minUnits)} ~ 모집 ${formatUnits(units)}`}
        error={
          issued !== "" && !issuedValid
            ? "최소 성립 좌수와 모집 좌수 사이로 입력해 주세요."
            : null
        }
      >
        <input
          id="sim-issued"
          inputMode="numeric"
          value={issued}
          onChange={(event) =>
            setIssued(event.target.value.replace(/[^0-9]/g, "").slice(0, 18))
          }
          className={`${inputClass} text-right tabular-nums`}
        />
      </FormField>

      <table className="mt-4 w-full text-small">
        <thead>
          <tr className="text-muted">
            <th scope="col" className="pb-2 text-left font-medium">
              구분
            </th>
            <th scope="col" className="pb-2 text-right font-medium">
              설계 비율
            </th>
            <th scope="col" className="pb-2 text-right font-medium">
              적용 비율
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line border-t border-line tabular-nums">
          <tr>
            <th scope="row" className="py-2 text-left font-medium">
              투자자 몫
            </th>
            <td className="py-2 text-right">{formatBp(investorShareBp)}</td>
            <td className="py-2 text-right font-bold text-accent">
              {scaled ? formatBp(scaled.investorShareBp) : "—"}
            </td>
          </tr>
          <tr>
            <th scope="row" className="py-2 text-left font-medium">
              기업 몫
            </th>
            <td className="py-2 text-right">{formatBp(companyShareBp)}</td>
            <td className="py-2 text-right font-bold">
              {scaled ? formatBp(scaled.companyShareBp) : "—"}
            </td>
          </tr>
          <tr>
            <th scope="row" className="py-2 text-left font-medium text-muted">
              합계
            </th>
            <td className="py-2 text-right text-muted">100%</td>
            <td className="py-2 text-right text-muted">
              {scaled ? "100%" : "—"}
            </td>
          </tr>
        </tbody>
      </table>
      <p className="mt-3 text-caption text-muted">
        0.01% 미만은 투자자 몫에서 버리고 기업 몫에 더합니다.
      </p>
    </Card>
  );
}
