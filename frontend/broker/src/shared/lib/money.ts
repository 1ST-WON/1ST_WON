const numberFormatter = new Intl.NumberFormat("ko-KR");
const EOK = BigInt(100000000);
const TEN = BigInt(10);

export function formatWon(amount: string): string {
  return `${numberFormatter.format(BigInt(amount))}원`;
}

export function formatUnits(quantity: string): string {
  return `${numberFormatter.format(BigInt(quantity))}좌`;
}

export function formatEok(amount: string): string {
  const tenths = (BigInt(amount) * TEN) / EOK;
  const whole = tenths / TEN;
  const fraction = tenths % TEN;
  return `${numberFormatter.format(whole)}.${fraction}억`;
}

export function formatCount(count: string): string {
  return `${numberFormatter.format(BigInt(count))}건`;
}

const WON_DIGITS = /^[1-9][0-9]*$/;
// 1,000조 원 미만. 원화 컬럼(NUMERIC(19,0)) 범위 안에서 입력 실수를 막는 상한이다.
const WON_INPUT_MAX_DIGITS = 18;

/** 입력란의 쉼표·공백을 지운 숫자 문자열을 돌려준다. 숫자 외 문자는 버린다. */
export function toWonDigits(input: string): string {
  return input.replace(/[^0-9]/g, "").replace(/^0+/, "");
}

/** 원 단위 양의 정수 문자열인지 확인한다. */
export function isValidWonAmount(amount: string): boolean {
  return WON_DIGITS.test(amount) && amount.length <= WON_INPUT_MAX_DIGITS;
}

/** 입력 중인 숫자 문자열에 천 단위 쉼표를 붙인다. */
export function formatWonInput(digits: string): string {
  return digits === "" ? "" : numberFormatter.format(BigInt(digits));
}

/** 바이트 수를 KB·MB로 표시한다. */
export function formatFileSize(sizeBytes: string): string {
  const bytes = BigInt(sizeBytes);
  const KB = BigInt(1024);
  const MB = KB * KB;
  if (bytes < KB) return `${bytes}B`;
  if (bytes < MB) return `${bytes / KB}KB`;
  const tenths = (bytes * TEN) / MB;
  return `${tenths / TEN}.${tenths % TEN}MB`;
}

const HUNDRED = BigInt(100);

/** 금액을 1좌 금액으로 나눈 좌수. 나누어떨어지지 않으면 null. */
export function unitsForAmount(
  amountWon: string,
  unitPriceWon: string,
): string | null {
  const amount = BigInt(amountWon);
  const unit = BigInt(unitPriceWon);
  if (unit <= BigInt(0) || amount % unit !== BigInt(0)) return null;
  return (amount / unit).toString();
}

/** 좌수 × 1좌 금액 */
export function amountForUnits(units: string, unitPriceWon: string): string {
  return (BigInt(units) * BigInt(unitPriceWon)).toString();
}

export function formatQuantityPercent(
  quantity: string,
  target: string,
): string {
  const total = BigInt(target);
  if (total <= 0n) return "";
  return `${numberFormatter.format((BigInt(quantity) * HUNDRED) / total)}%`;
}

/** 금액의 정수 퍼센트(원 미만 버림). */
export function percentOfWon(amountWon: string, percent: number): string {
  return ((BigInt(amountWon) * BigInt(percent)) / HUNDRED).toString();
}

export function compareWon(a: string, b: string): -1 | 0 | 1 {
  const diff = BigInt(a) - BigInt(b);
  return diff === BigInt(0) ? 0 : diff < BigInt(0) ? -1 : 1;
}

/** 금액 안에서 살 수 있는 최대 좌수(버림). */
export function maxUnitsWithin(
  amountWon: string,
  unitPriceWon: string,
): string {
  return (BigInt(amountWon) / BigInt(unitPriceWon)).toString();
}

/** 원화 금액 합계 */
export function sumWon(amounts: string[]): string {
  return amounts
    .reduce((total, amount) => total + BigInt(amount), BigInt(0))
    .toString();
}
