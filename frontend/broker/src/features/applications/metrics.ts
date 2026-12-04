import { PATENT_COMMERCIALIZATION_CATEGORY } from "./stage";
import type { Application } from "./types";

const EOK = 100_000_000;

/** 억 단위 금액을 "50억원", "12.5억원"처럼 보여 준다. */
export function eokWonLabel(amountWon: string): string {
  const eok = Number(BigInt(amountWon)) / EOK;
  return `${Number.isInteger(eok) ? eok.toLocaleString("ko-KR") : eok.toFixed(1)}억원`;
}

/** 사업 심사에서 확정한 승인 조달금액. 기업 희망 금액·모의 가치평가 금액과 별개의 값이다. */
export function approvedAmountOf(application: Application): string {
  return application.approvedAmountWon ?? application.offer.targetAmountWon;
}

export interface FundUseItem {
  label: string;
  amountWon: string;
  /** 비중(%). 소수 첫째 자리까지 */
  percent: string;
}

// 사업유형별 자금 사용 항목과 기본 비중(%, 합계 100)
const FUND_USE_TEMPLATES: Record<string, Array<[string, number]>> = {
  [PATENT_COMMERCIALIZATION_CATEGORY]: [
    ["연구개발", 30],
    ["설비·양산 준비", 25],
    ["인허가·특허 유지", 20],
    ["마케팅·판로 개척", 15],
    ["운영자금", 10],
  ],
  "신제품 양산": [
    ["설비 투자", 40],
    ["원자재·생산", 25],
    ["연구개발", 15],
    ["마케팅·판로 개척", 10],
    ["운영자금", 10],
  ],
  "콘텐츠 제작": [
    ["제작비", 55],
    ["마케팅·배급", 20],
    ["인건비", 15],
    ["운영자금", 10],
  ],
};

/**
 * 자금 사용 계획. 기업이 사업계획서에 적은 계획을 대신하는 시연용 산정값이다.
 * 조달 목표금액을 항목 비중대로 나누고, 마지막 항목이 나머지를 받아 합계가 목표금액과 정확히 같다.
 */
export function fundUsePlanOf(application: Application): FundUseItem[] {
  const template =
    FUND_USE_TEMPLATES[application.project.category] ??
    FUND_USE_TEMPLATES["신제품 양산"];
  const total = BigInt(application.offer.targetAmountWon);
  // 신청마다 첫 두 항목의 비중을 조금 옮겨 같은 유형이어도 다르게 보이게 한다.
  const n = Number.parseInt(application.id.slice(-4), 10) || 1;
  const shift = n % 3;
  const weights = template.map(([, weight], index) =>
    index === 0 ? weight + shift : index === 1 ? weight - shift : weight,
  );

  let allocated = BigInt(0);
  return template.map(([label], index) => {
    const isLast = index === template.length - 1;
    const amount = isLast
      ? total - allocated
      : (total * BigInt(weights[index])) / BigInt(100);
    allocated += amount;
    return {
      label,
      amountWon: amount.toString(),
      percent:
        total === BigInt(0)
          ? "0.0"
          : (Number((amount * BigInt(1000)) / total) / 10).toFixed(1),
    };
  });
}

/** 사업기간. 사업계획서의 18개월 계획을 접수 다음 달 1일 착수 기준으로 풀어 쓴다. */
export function projectPeriodOf(application: Application): string {
  const submitted = new Date(application.submittedAt);
  const start = new Date(
    Date.UTC(submitted.getUTCFullYear(), submitted.getUTCMonth() + 1, 1),
  );
  const end = new Date(
    Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 18, 0),
  );
  const fmt = (date: Date) => date.toISOString().slice(0, 10);
  return `${fmt(start)} ~ ${fmt(end)} (18개월)`;
}
