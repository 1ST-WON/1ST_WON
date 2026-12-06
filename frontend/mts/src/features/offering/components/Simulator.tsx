import { useState } from "react";
import { Icon } from "@/shared/components/Icon";
import {
  formatInteger,
  formatWon as won,
  scaleUnits,
  simulateOffering,
} from "@/shared/lib/money";
import type { ScenarioModel } from "../mocks/details";

const scenarios = [70, 100, 130];
const tone = (amount: bigint) =>
  amount > BigInt(0) ? "gain" : amount < BigInt(0) ? "loss" : "";

export default function Simulator({
  model,
  unitLabel,
}: {
  model: ScenarioModel;
  unitLabel: string;
}) {
  const sale = model.saleUnit || "세트";
  const [amountText, setAmountText] = useState("200000");
  const [scenario, setScenario] = useState<number | "custom">(100);
  const [customSets, setCustomSets] = useState(String(model.targetSets));
  const sets =
    scenario === "custom"
      ? BigInt(customSets || "0")
      : scaleUnits(model.targetSets, BigInt(scenario));
  const result = simulateOffering(model, BigInt(amountText || "0"), sets);
  const enough = result.tokens >= BigInt(1);
  return (
    <section className="biz-sim" aria-labelledby="sim-title">
      <small>내 투자금으로 살펴보기</small>
      <h3 id="sim-title">
        판매 결과에 따라,
        <br />내 몫은 어떻게 달라질까요?
      </h3>
      <p className="biz-sim-lead">
        판매 목표({formatInteger(model.targetSets)}
        {sale})를 기준으로 사업 성과를 바꿔보세요. 판매량·관객·단가·비용은
        사업계획 예시의 가정이며 확정 실적이 아니에요. 배분에는 시연용 계약
        산식을 적용해요.
      </p>
      <label className="biz-field" htmlFor="sim-amount">
        비교해 볼 투자금
      </label>
      <div className="biz-amount">
        <input
          id="sim-amount"
          inputMode="numeric"
          autoComplete="off"
          value={formatInteger(BigInt(amountText || "0"))}
          onChange={(e) => {
            const digits = e.target.value.replace(/\D/g, "").slice(0, 9);
            setAmountText(digits.replace(/^0+/, ""));
          }}
        />
        <span>원</span>
      </div>
      <div className="biz-chips" role="group" aria-label="판매 결과">
        {scenarios.map((n) => (
          <button
            key={n}
            aria-pressed={scenario === n}
            onClick={() => {
              setScenario(n);
              setCustomSets(String(scaleUnits(model.targetSets, BigInt(n))));
            }}
          >
            목표 {n}%
          </button>
        ))}
      </div>
      <p className="biz-sim-basis">
        {scenario === "custom" ? "직접 입력" : "사업계획 예시"} · 판매량{" "}
        {formatInteger(sets)}
        {sale}
      </p>
      <details className="biz-fold">
        <summary>
          판매 결과 직접 입력
          <Icon name="down" size={20} />
        </summary>
        <label className="biz-field" htmlFor="sim-sets">
          판매량 ({sale})
        </label>
        <div className="biz-amount">
          <input
            id="sim-sets"
            inputMode="numeric"
            autoComplete="off"
            value={customSets}
            onChange={(e) => {
              setCustomSets(e.target.value.replace(/\D/g, "").slice(0, 6));
              setScenario("custom");
            }}
          />
          <span>{sale}</span>
        </div>
      </details>
      {!enough ? (
        <p className="biz-sim-warn" role="status">
          1{unitLabel}({won(model.tokenPrice)}) 이상 입력하면 계산해 드려요.
        </p>
      ) : (
        <dl className="biz-result" aria-live="polite">
          <div>
            <dt>계산상 취득 수량</dt>
            <dd>
              {formatInteger(result.tokens)}
              {unitLabel} · {won(result.principal)}
            </dd>
          </div>
          <div className="biz-result-main">
            <dt>사업 종료 시 회수액</dt>
            <dd>{won(result.payout)}</dd>
          </div>
          <div>
            <dt>투자금 대비 손익</dt>
            <dd className={tone(result.gain)}>
              {result.gain > BigInt(0)
                ? "+" + won(result.gain)
                : won(result.gain)}
            </dd>
          </div>
          <div>
            <dt>세전 누적 수익률</dt>
            <dd className={tone(result.gain)}>
              {result.gain > BigInt(0)
                ? "+" + result.rate + "%"
                : result.rate + "%"}
            </dd>
          </div>
          <div>
            <dt>내 손익이 0원 이상이 되는 최소 판매 수준</dt>
            <dd>
              {formatInteger(model.recoverySets)}
              {sale}
            </dd>
          </div>
        </dl>
      )}
      <p className="biz-sim-note">
        18개월 사업 종료까지 보유한 세전 예시에요. 연 수익률이나 수익의
        최저·최고 범위를 뜻하지 않아요. 원금과 수익은 보장되지 않아요.
      </p>
      <details className="biz-fold">
        <summary>
          계산 과정과 계약 규칙 보기
          <Icon name="down" size={20} />
        </summary>
        <ol className="biz-calc">
          <li>
            {sale}당 분배 대상 이익은 약 {won(result.perSet)}으로 가정하고,
            판매량이 손익분기({formatInteger(model.breakEvenSets)}
            {sale})를 넘은 만큼만 이익으로 봐요.
          </li>
          <li>
            입력한 판매량 {formatInteger(sets)}
            {sale}의 분배 대상 이익은 {won(result.profit)}이에요.
          </li>
          <li>
            이 중 {String(model.investorSharePercent)}%인 {won(result.pool)}이
            공모 투자자 전체에 배분돼요.
          </li>
          <li>
            내 몫 = 전체 배분액 × 내 토큰 {formatInteger(result.tokens)} ÷ 전체{" "}
            {formatInteger(model.totalTokens)}
            {unitLabel} = {won(result.payout)}
          </li>
          <li>
            별도 원금 반환은 없어서, 회수액이 투자금보다 작으면 그 차이만큼
            손실이에요.
          </li>
        </ol>
      </details>
    </section>
  );
}
