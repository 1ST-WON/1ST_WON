import { useState } from "react";
import { Icon } from "@/shared/components/Icon";
import {
  formatCompactWon,
  formatInteger,
  formatWon,
  percentageText,
  scaleUnits,
} from "@/shared/lib/money";
import type { showcaseOffering } from "../mocks/showcase";

type Showcase = NonNullable<ReturnType<typeof showcaseOffering>>;
const costColors = ["c-make", "c-offer", "c-sell", "c-ops"];

export function ShowcaseBusiness({ showcase }: { showcase: Showcase }) {
  const { operatingPlan, steps, sales, salesUnit, costs } = showcase.profile;
  const maxSales = sales.reduce(
    (max, [, quantity]) => (quantity > max ? quantity : max),
    BigInt(0),
  );

  return (
    <>
      <div className="biz-panel">
        <small>투자 대상 사업</small>
        <h3>사업 소개</h3>
        <p>{showcase.summary}</p>
        <p>{operatingPlan}</p>
      </div>
      <h3 className="biz-sub-heading">사업은 이렇게 진행돼요</h3>
      <ol className="biz-steps">
        {steps.map((step, index) => (
          <li key={step}>
            <small>{index + 1}</small>
            {step}
          </li>
        ))}
      </ol>
      <h3 className="biz-sub-heading">공급 계획</h3>
      <p className="biz-note plain">
        공급처별 목표 수량을 보여주는 시연 예시예요.
      </p>
      <ul className="biz-bars">
        {sales.map(([channel, quantity]) => (
          <li key={channel}>
            <span>{channel}</span>
            <i aria-hidden="true">
              <b style={{ width: `${percentageText(quantity, maxSales)}%` }} />
            </i>
            <em>
              {formatInteger(quantity)}
              {salesUnit}
            </em>
          </li>
        ))}
      </ul>
      <h3 className="biz-sub-heading">자금을 어디에 사용하나요?</h3>
      <div className="biz-plan">
        <p>{showcase.purpose}</p>
      </div>
      <p className="biz-note plain">
        항목별 비중은 자금 사용 방식을 설명하기 위한 시연 예시예요.
      </p>
      <div className="biz-stack" aria-hidden="true">
        {costs.map(([label, percent], index) => (
          <i
            key={label}
            className={costColors[index]}
            style={{ width: `${percent}%` }}
          />
        ))}
      </div>
      <ul className="biz-legend">
        {costs.map(([label, percent], index) => (
          <li key={label}>
            <span>
              <i aria-hidden="true" className={costColors[index]} />
              {label}
            </span>
            <b>{formatInteger(percent)}%</b>
          </li>
        ))}
      </ul>
    </>
  );
}

export function ShowcaseCompany({ showcase }: { showcase: Showcase }) {
  const { companyIntro, companyStrengths, financials } = showcase.profile;
  return (
    <>
      <h3 className="biz-company">{showcase.company}</h3>
      <p className="biz-facts">{showcase.category}</p>
      <p className="biz-text">{companyIntro}</p>
      <h3 className="biz-sub-heading">사업에 활용하는 역량</h3>
      <ul className="biz-list">
        {companyStrengths.map((strength, index) => (
          <li key={strength}>
            <small>0{index + 1}</small>
            {strength}
          </li>
        ))}
      </ul>
      <h3 className="biz-sub-heading">시연용 기업 실적</h3>
      <p className="biz-unit">가상 실적 · 단위 억 원</p>
      <table className="biz-table" aria-label="시연용 기업 실적">
        <thead>
          <tr>
            <th scope="col">회계 기간</th>
            <th scope="col">매출</th>
            <th scope="col">영업이익</th>
          </tr>
        </thead>
        <tbody>
          {financials.map(([period, revenue, profit]) => (
            <tr key={period}>
              <th scope="row">{period}</th>
              <td>{revenue}</td>
              <td>{profit}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

const exampleProfits = [BigInt(0), BigInt(50000000), BigInt(100000000)];

function DistributionExample({ share }: { share: bigint }) {
  const [profit, setProfit] = useState(exampleProfits[1]);
  const pool = scaleUnits(profit, share);
  const received = scaleUnits(pool, BigInt(1));

  return (
    <div className="biz-sim">
      <small>시연용 계산 예시</small>
      <h3>사업 이익에 따라 얼마를 받나요?</h3>
      <p className="biz-sim-lead">
        전체 발행 좌수의 1%를 기준일에 보유했다고 가정해요. 배분 대상 사업
        이익을 바꿔 보세요.
      </p>
      <div className="biz-chips" role="group" aria-label="예시 사업 이익">
        {exampleProfits.map((amount) => (
          <button
            key={amount.toString()}
            type="button"
            aria-pressed={profit === amount}
            onClick={() => setProfit(amount)}
          >
            {formatCompactWon(amount)}
          </button>
        ))}
      </div>
      <dl className="biz-result" aria-live="polite">
        <div>
          <dt>투자자 전체 배분금 ({formatInteger(share)}%)</dt>
          <dd>{formatWon(pool)}</dd>
        </div>
        <div className="biz-result-main">
          <dt>내 분배금 예시 (발행 좌수의 1%)</dt>
          <dd>{formatWon(received)}</dd>
        </div>
      </dl>
      <p className="biz-sim-note">
        계약 배분 구조를 설명하는 세전 예시예요. 실제 사업 성과에 따라 분배금이
        없거나 투자원금의 전부 또는 일부를 잃을 수 있어요.
      </p>
    </div>
  );
}

export function ShowcaseContract({ showcase }: { showcase: Showcase }) {
  const flow = [
    "대상 사업의 매출·비용 정산",
    "계약상 배분 대상 이익 확정",
    "기준일 보유 좌수에 비례해 배분",
  ];
  return (
    <>
      <div className="biz-panel">
        <h3>어떤 성과를 나눠 받나요?</h3>
        <p>{showcase.revenue}</p>
        <p>{showcase.profile.contractScope}</p>
      </div>
      <ol className="biz-flow">
        {flow.map((step, index) => (
          <li
            key={step}
            className={index === flow.length - 1 ? "last" : undefined}
          >
            <small>{index + 1}</small>
            <b>{step}</b>
          </li>
        ))}
      </ol>
      <DistributionExample share={BigInt(showcase.share)} />
    </>
  );
}

export function ShowcaseRisks({ showcase }: { showcase: Showcase }) {
  return (
    <>
      <h3 className="biz-sub-heading">이 사업에서 살펴볼 위험</h3>
      <p className="biz-note plain">
        사업별 위험과 대응 계획을 설명하는 시연 예시예요.
      </p>
      {showcase.profile.risks.map(([risk, response]) => (
        <div className="biz-panel" key={risk}>
          <h3>{risk}</h3>
          <p>{response}</p>
        </div>
      ))}
      <p className="biz-note">
        <Icon name="info" size={16} />
        대응 계획을 실행하더라도 사업 손실이나 투자원금 손실이 발생할 수 있어요.
      </p>
    </>
  );
}

export function ShowcaseDisclosureGuide({ showcase }: { showcase: Showcase }) {
  const items = [
    ["사업 범위 확인", showcase.profile.contractScope],
    ["자금 사용 계획 확인", showcase.purpose],
    [
      "위험과 분배 조건 확인",
      "사업의 주요 위험, 계약상 배분 대상 이익과 기준일 조건을 실제 투자설명서에서 확인해 주세요.",
    ],
  ];
  return (
    <>
      <h3 className="biz-sub-heading">투자설명서에서 확인할 항목</h3>
      <ul className="biz-docs">
        {items.map(([heading, text]) => (
          <li key={heading}>
            <details>
              <summary>
                {heading}
                <Icon name="down" size={20} />
              </summary>
              <p>{text}</p>
            </details>
          </li>
        ))}
      </ul>
    </>
  );
}
