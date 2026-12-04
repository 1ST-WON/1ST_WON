// 비율은 0.01% 단위 정수(basis point, "3050" = 30.50%) 문자열로 다룬다.
// 부동소수점 오차 없이 합계 100%를 정확히 검사하기 위해서다.
export const FULL_BP = "10000";

const PERCENT_INPUT = /^(100(\.0{1,2})?|[0-9]{1,2}(\.[0-9]{1,2})?)$/;

/** "30.5" 같은 퍼센트 입력을 basis point 문자열로 바꾼다. 형식이 틀리면 null. */
export function percentInputToBp(input: string): string | null {
  const trimmed = input.trim();
  if (!PERCENT_INPUT.test(trimmed)) return null;
  const [whole, fraction = ""] = trimmed.split(".");
  return (
    BigInt(whole) * BigInt(100) +
    BigInt(fraction.padEnd(2, "0"))
  ).toString();
}

/** basis point 문자열을 입력란용 퍼센트 문자열로 바꾼다("3050" → "30.5"). */
export function bpToPercentInput(bp: string): string {
  const value = BigInt(bp);
  const whole = value / BigInt(100);
  const fraction = (value % BigInt(100))
    .toString()
    .padStart(2, "0")
    .replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : whole.toString();
}

export function formatBp(bp: string): string {
  return `${bpToPercentInput(bp)}%`;
}

export function isValidBp(bp: string): boolean {
  return /^[0-9]+$/.test(bp) && BigInt(bp) <= BigInt(FULL_BP);
}
