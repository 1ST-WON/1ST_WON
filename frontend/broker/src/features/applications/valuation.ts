import { PATENT_COMMERCIALIZATION_CATEGORY } from "./stage";
import type { Application, EvidenceFile, IpValuationMethod } from "./types";

export interface ExternalValuationResult {
  evaluator: string;
  evaluatedOn: string;
  amountWon: string;
  method: IpValuationMethod;
  /** 산정 근거 요약 */
  memo: string;
  evidence: EvidenceFile;
}

const MOCK_EVALUATOR = "한국IP평가원";

const METHOD_BY_CATEGORY: Record<string, IpValuationMethod> = {
  [PATENT_COMMERCIALIZATION_CATEGORY]: "INCOME",
  "신제품 양산": "COST",
  "콘텐츠 제작": "MARKET",
};

const BASIS_BY_METHOD: Record<IpValuationMethod, string> = {
  INCOME:
    "기술 기여도와 잔존 경제적 수명을 반영해 예상 현금흐름을 현재가치로 환산한 수익접근법 평가",
  MARKET:
    "유사 거래 사례의 가격 배수를 비교하고 사업 규모를 보정한 시장접근법 평가",
  COST: "사업에 투입된 설비·개발 비용을 재취득 기준으로 산정하고 진부화를 차감한 원가접근법 평가",
};

/** 시연용 실패 응답: 신청 번호가 5의 배수인 사업의 첫 요청은 평가기관 응답 오류로 실패한다. */
export function shouldMockFail(
  application: Application,
  round: number,
): boolean {
  const n = Number.parseInt(application.id.slice(-4), 10) || 1;
  return round === 1 && n % 5 === 0;
}

/**
 * 외부 평가기관의 모의 응답. 실제 평가기관 API와 평가 모델은 범위 밖이므로,
 * 신청 번호와 조달 목표금액으로 항상 같은 값이 나오게 만든 시연용 결과다.
 * (SEC-008: 시연 데이터로 요청·응답을 처리한다.)
 */
export function mockExternalValuation(
  application: Application,
  today: string,
  nowIso: string,
): ExternalValuationResult {
  const n = Number.parseInt(application.id.slice(-4), 10) || 1;
  const target = BigInt(application.offer.targetAmountWon);
  // 조달 목표금액의 2.0~3.5배, 천만 원 단위로 맞춘다.
  const factorPermille = BigInt(2000 + (n % 7) * 250);
  const unit = BigInt(10_000_000);
  const amount = ((target * factorPermille) / BigInt(1000) / unit) * unit;
  const method = METHOD_BY_CATEGORY[application.project.category] ?? "INCOME";

  return {
    evaluator: MOCK_EVALUATOR,
    evaluatedOn: today,
    amountWon: amount.toString(),
    method,
    memo: BASIS_BY_METHOD[method],
    evidence: {
      name: `IP가치평가서_${application.company.name}.pdf`,
      sizeBytes: String(1_850_000 + n * 12_345),
      uploadedAt: nowIso,
    },
  };
}
