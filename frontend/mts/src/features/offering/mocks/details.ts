import {
  amountForUnits,
  formatCompactWon,
  formatInteger,
  percentageText,
} from "@/shared/lib/money";
import { otherBusinesses, wattOn } from "./sourceContent";

type DetailConfig = (typeof otherBusinesses)[keyof typeof otherBusinesses];
type Budget = readonly (readonly [string, string, string])[];

function sumBudget(rows: Budget) {
  return rows.reduce((sum, row) => sum + BigInt(row[1]), BigInt(0));
}

function man(value: bigint) {
  return formatCompactWon(amountForUnits(value, BigInt(10_000)));
}

function budgetRows(rows: Budget, total: bigint) {
  return rows.map(
    ([name, value, color]) =>
      [
        name,
        man(BigInt(value)),
        percentageText(BigInt(value), total),
        percentageText(BigInt(value), total, true),
        color,
      ] as const,
  );
}

function originalBudgetRows(
  rows: readonly (readonly [string, string, string, string])[],
) {
  return rows.map(
    ([name, value, pct, color]) =>
      [
        name,
        man(BigInt(value)),
        pct,
        pct.includes(".") ? pct : pct + ".0",
        color,
      ] as const,
  );
}

function percentShare(share: string) {
  const [whole, fraction = ""] = share.split(".");
  return BigInt(whole + fraction.padEnd(2, "0"));
}

function modelValues(model: DetailConfig["model"] | typeof wattOn.model) {
  return {
    saleUnit: model.saleUnit,
    tokenPrice: BigInt(model.tokenPrice),
    totalTokens: BigInt(model.totalTokens),
    investorSharePercent: percentShare(model.investorShare),
    targetSets: BigInt(model.targetSets),
    breakEvenSets: BigInt(model.breakEvenSets),
    recoverySets: BigInt(model.recoverySets),
  };
}

export type ScenarioModel = ReturnType<typeof modelValues>;

function makeDetail(c: DetailConfig) {
  const share = percentShare(c.model.investorShare);
  const total = sumBudget(c.funding);
  const used = sumBudget(c.uses);
  const own = BigInt(c.funding[0][1]);
  const raiseText = formatCompactWon(
    amountForUnits(BigInt(c.model.totalTokens), BigInt(c.model.tokenPrice)),
  );
  const unit = c.model.saleUnit;
  const round = `${c.code}-2026-01`;
  const docs = [
    [
      "공모 조건 안내",
      `모집 금액은 ${raiseText}(${formatInteger(BigInt(c.model.totalTokens))}토큰)이고 1토큰 가격은 ${formatInteger(BigInt(c.model.tokenPrice))}원이에요. 청약은 1인당 ${formatInteger(BigInt(c.minUnits))}토큰 이상 ${formatInteger(BigInt(c.maxUnits))}토큰 이하로 할 수 있고, 청약금은 신청 시 전액 납입해요. 청약 결과와 배정은 청약 마감 후 안내해요. (모의 청약)`,
    ],
    [
      "사업계획서 요약",
      `${c.months}개월 동안 ${c.name}의 ${formatInteger(BigInt(c.model.targetSets))}${unit} 공급을 목표로 해요. ${c.steps.join(" → ")} 순서로 진행하며, 채널별 판매 목표는 사업계획의 가정이에요.`,
    ],
    [
      "투자계약 조건",
      `투자자는 이 프로젝트의 분배 대상 이익 중 ${share}%를 보유 토큰 비율에 따라 배분받아요. 프로젝트 종료 후 정산하며, 별도의 원금 반환 조항은 없어요.`,
    ],
    [
      "투자 위험 안내",
      `${c.riskShort} 등으로 투자원금의 일부 또는 전부를 잃을 수 있어요. 예시 수익은 확정 수익이 아니에요.`,
    ],
  ] as const;
  return {
    image: c.image,
    eyebrow: c.eyebrow,
    headline: c.headline,
    tagline: "우리투자증권 심사 완료 · 단위 프로젝트 수익배분형",
    business: {
      note: "회사의 주식이 아닌 이 사업의 계약상 성과에 투자해요. 원금과 수익은 보장되지 않아요.",
      targetLabel: "투자 대상 사업",
      targetTitle: c.targetTitle,
      targetBody: c.targetBody,
      stepsTitle: "어떤 순서로 진행하나요?",
      steps: c.steps,
      planTitle: "얼마나 공급할 계획인가요?",
      planHeadline: `판매 목표 ${formatInteger(BigInt(c.model.targetSets))}${unit}`,
      planNote: `${c.months}개월 사업 계획 · 판매 계약이나 확정 주문을 뜻하지 않아요.`,
      channelsNote:
        "사업계획의 채널별 판매 목표예요. 확보된 주문과 구분해 읽어주세요.",
      channels: c.channels,
    },
    company: {
      title: "어떤 기업이 실행하나요?",
      name: c.issuer,
      facts: c.facts,
      body: c.companyBody,
      financialsTitle: "기업 실적은 어떤가요?",
      financialsUnit: "기업 전체 실적 · 단위: 억 원",
      financialsHead: ["연도", "매출", "영업이익"],
      financials: c.financials,
      financialsNote:
        "기업 전체 실적이에요. 이번 투자 대상 사업의 수익이나 투자자의 수익률을 뜻하지 않아요.",
    },
    deal: {
      title: "수익은 어떻게 배분받나요?",
      shareTitle: "사업 이익을 나눠 받아요",
      shareBody: `계약상 분배 대상 사업 이익의 ${share}%를 공모 투자자에게 배분합니다. 별도 원금 반환은 없습니다.`,
      flow: [
        "판매대금",
        "변동비·고정비 차감",
        "분배 대상 이익",
        `투자자 전체 ${share}%`,
      ],
      allTitle: `${share}%를 모두 받나요?`,
      allBody:
        "배분율은 공모 투자자 전체에 적용돼요. 내 회수액은 전체 배분액에 내가 보유한 토큰 비율을 적용해 계산해요.\n\n원금을 별도로 돌려주는 계약이 아니에요.",
      fundingTitle: "사업 자금은 어떻게 조달하나요?",
      fundingNote: `조달 총액 ${man(total)} · 기업이 ${percentageText(own, total)}%(${man(own)})를 자기자본으로 먼저 투입해요`,
      funding: budgetRows(c.funding, total),
      usesTitle: "어디에 사용하나요?",
      usesNote: `사용 계획 합계 ${man(used)}`,
      uses: budgetRows(c.uses, used),
      usesFootnote:
        "같은 색은 비슷한 사용 목적이에요. 조달 출처와 사용처가 일대일로 대응한다는 뜻은 아니에요.",
      recoveryTitle: "흑자면 원금도 받나요?",
      recoveryBody:
        "발행가 기준 가상 산식이에요. 원금 별도 반환이 없어 사업 흑자만으로 투자금 회수가 보장되지 않아요.",
    },
    model: modelValues(c.model),
    risk: {
      title: "어떤 경우에 손실이 나나요?",
      intro:
        "발행기업의 기존 사업에서 발생하는 수익, 기업 자체의 지분 및 본 계약에서 정하지 않은 기타 사업에 대한 권리는 포함되지 않습니다.",
      items: c.risks,
      remember:
        "사업 성과 및 계약 조건에 따라 투자원금의 일부 또는 전부를 손실할 수 있으며, 원금과 수익은 보장되지 않습니다. 거래 상대방이 없으면 원하는 시점에 팔기 어려울 수 있어요.",
    },
    prospectus: {
      title: "모의 투자설명서",
      version: "DEMO-1.0",
      tag: "시연용 문서",
      round,
    },
    riskChecks: [
      [
        "loss",
        "원금 손실 위험",
        "사업 성과에 따라 투자원금의 일부 또는 전부를 잃을 수 있어요.",
      ],
      [
        "uncertain",
        "사업 성과와 분배의 불확실성",
        `투자자 전체 몫은 계약상 분배 재원의 ${share}%예요. 확정 수익률이 아니며 분배금은 0원일 수 있어요.`,
      ],
      [
        "liquidity",
        "중도 매도·환금성 위험",
        "거래가 시작되어도 매수자가 없으면 원하는 시점이나 가격에 팔기 어려워요.",
      ],
      [
        "scope",
        "내가 취득하는 권리의 범위",
        `${c.issuer} 전체의 지분·특허·제품 소유권이 아닌, 해당 사업의 계약상 성과에 대한 권리예요. 별도 원금 상환을 전제하지 않아요.`,
      ],
    ] as const,
    docs: {
      title: "어떤 자료를 확인하나요?",
      note: "아래 자료는 투자 분석 체험용 요약이에요. 실제 공시 원문이 아니에요.",
      items: docs,
    },
  };
}

export const details = {
  WO101: {
    ...wattOn,
    model: modelValues(wattOn.model),
    deal: {
      ...wattOn.deal,
      funding: originalBudgetRows(wattOn.deal.funding),
      uses: originalBudgetRows(wattOn.deal.uses),
    },
  },
  WO202: makeDetail(otherBusinesses.WO202),
  WO303: makeDetail(otherBusinesses.WO303),
  WO404: makeDetail(otherBusinesses.WO404),
};

export type OfferingDetail = (typeof details)[keyof typeof details];
