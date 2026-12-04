// 백엔드 상태값(03_STATUS_CODE)을 웹 화면의 상태값으로 바꾸는 공통 도구.
// 도메인별 매핑표는 각 feature의 `api-status.ts`에 둔다.
//
// 원칙
// - 모르는 값은 조용히 기본값으로 바꾸지 않고 UnknownStatusError를 던진다. 명세가 바뀌었는데
//   화면이 엉뚱한 상태를 보여 주는 것보다, 바로 드러나는 편이 안전하다.
// - 웹 상태 하나가 백엔드 상태 여러 개를 묶을 수 있다(여러 개 → 하나). 그래서 목록 필터는
//   웹 상태를 백엔드 상태 목록으로 되돌려 보낸다(`apiStatusesOf`).

export class UnknownStatusError extends Error {
  constructor(
    readonly domain: string,
    readonly value: string,
  ) {
    super(`알 수 없는 ${domain} 상태값입니다: ${value}`);
    this.name = "UnknownStatusError";
  }
}

export interface StatusMapper<Api extends string, Web extends string> {
  /** 백엔드 상태 → 웹 상태. 표에 없으면 UnknownStatusError */
  fromApi(value: string): Web;
  /** 웹 상태 하나에 해당하는 백엔드 상태 목록. 목록 조회의 status 조건에 쓴다. */
  apiStatusesOf(web: Web): Api[];
}

/** 백엔드 상태 → 웹 상태 표로 변환기를 만든다. */
export function createStatusMapper<Api extends string, Web extends string>(
  domain: string,
  table: Record<Api, Web>,
): StatusMapper<Api, Web> {
  return {
    fromApi(value) {
      if (!Object.hasOwn(table, value))
        throw new UnknownStatusError(domain, value);
      return table[value as Api];
    },
    apiStatusesOf(web) {
      return (Object.keys(table) as Api[]).filter((key) => table[key] === web);
    },
  };
}
