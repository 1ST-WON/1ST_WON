// 명세와 포털 내부 표현의 차이를 맞추는 변환.
// 포털은 비율을 bp 정수 문자열("4000" = 40%), 목록 페이지를 1부터 쓰고
// 명세는 비율을 0~1, 페이지를 0부터 쓴다.

const RATIO_DIGITS = 4;

/** bp 문자열을 명세의 0~1 비율 문자열로 바꾼다. "4000" → "0.4", "10000" → "1" */
export function bpToRatio(bp: string): string {
  if (!/^[0-9]+$/.test(bp)) throw new Error(`올바른 bp 값이 아닙니다: ${bp}`);
  const value = BigInt(bp);
  const whole = value / BigInt(10 ** RATIO_DIGITS);
  const fraction = (value % BigInt(10 ** RATIO_DIGITS))
    .toString()
    .padStart(RATIO_DIGITS, "0")
    .replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : whole.toString();
}

/** 명세의 0~1 비율을 bp 문자열로 바꾼다. 0.4 → "4000". 소수 넷째 자리 아래는 버린다. */
export function ratioToBp(ratio: number | string): string {
  const text = typeof ratio === "number" ? ratio.toString() : ratio.trim();
  if (!/^[0-9]+(\.[0-9]+)?$/.test(text))
    throw new Error(`올바른 비율이 아닙니다: ${text}`);
  const [whole, fraction = ""] = text.split(".");
  return (
    BigInt(whole) * BigInt(10 ** RATIO_DIGITS) +
    BigInt(fraction.slice(0, RATIO_DIGITS).padEnd(RATIO_DIGITS, "0"))
  ).toString();
}

/** 포털의 1부터 시작하는 페이지를 명세의 0부터 시작하는 페이지로 */
export function toApiPage(page: number): number {
  return Math.max(page - 1, 0);
}

/** 명세의 0부터 시작하는 페이지를 포털의 1부터 시작하는 페이지로 */
export function fromApiPage(page: number): number {
  return page + 1;
}

/** 명세의 목록 크기 상한 */
export const MAX_PAGE_SIZE = 100;

export function clampPageSize(size: number): number {
  return Math.min(Math.max(size, 1), MAX_PAGE_SIZE);
}
