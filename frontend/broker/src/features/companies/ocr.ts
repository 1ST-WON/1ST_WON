import type { CompanyRegistration } from "./types";

export interface OcrRow {
  label: string;
  value: string;
  /** match: 일치 확인됨, review: 검토 필요, info: 참고 */
  state: "match" | "review" | "info";
}

/** 서류별 OCR 추출 정보. 시연용으로 신청 정보에서 만든다. 일치 여부는 담당자 확인 상태를 따른다. */
export function ocrByDocument(
  company: CompanyRegistration,
): Record<string, OcrRow[]> {
  const state = (checked: boolean): OcrRow["state"] =>
    checked ? "match" : "review";
  const { checks } = company;
  return {
    "biz-license": [
      {
        label: "사업자번호",
        value: company.businessNumber,
        state: state(checks["biz-number"]),
      },
      {
        label: "대표자명",
        value: company.ceo,
        state: state(checks["ceo-name"]),
      },
      {
        label: "본사 주소",
        value: company.address,
        state: state(checks.address),
      },
      { label: "업종", value: company.industry, state: "info" },
      {
        label: "공개 가능 항목",
        value: "IR/공시 활용",
        state: state(checks["public-info"]),
      },
    ],
    "corp-registry": [
      { label: "상호", value: company.name, state: "info" },
      {
        label: "대표자명",
        value: company.ceo,
        state: state(checks["ceo-name"]),
      },
      {
        label: "본점 주소",
        value: company.address,
        state: state(checks.address),
      },
      { label: "설립일", value: company.foundedOn, state: "info" },
    ],
    "ceo-id": [
      { label: "성명", value: company.ceo, state: state(checks["ceo-name"]) },
      { label: "발급 구분", value: "주민등록증(사본)", state: "info" },
    ],
    "company-intro": [
      { label: "회사명", value: company.name, state: "info" },
      { label: "주요 사업", value: company.intro.mainBusiness, state: "info" },
      {
        label: "공개 가능 항목",
        value: "IR/공시 활용",
        state: state(checks["public-info"]),
      },
    ],
    "manager-proof": [
      {
        label: "성명",
        value: company.manager.name,
        state: state(checks.authority),
      },
      {
        label: "소속·직위",
        value: company.manager.position,
        state: state(checks.authority),
      },
      { label: "재직 상태", value: "재직 중", state: "info" },
    ],
  };
}
