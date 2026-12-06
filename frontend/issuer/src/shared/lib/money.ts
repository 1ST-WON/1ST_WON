const INTEGER = /^-?\d+$/;
const RATE = /^\d+(\.\d+)?$/;
const PERCENT = /^\d{1,3}(\.\d{1,4})?$/;
const PERCENT_MAX = BigInt(100);
const EMPTY = "-";
const EOK = BigInt(100000000);
const MAN = BigInt(10000);
const ZERO = BigInt(0);

function groupInteger(value: string | null | undefined) {
  if (value == null || !INTEGER.test(value)) return undefined;
  return BigInt(value).toLocaleString("ko-KR");
}

export function formatWon(value: string | null | undefined) {
  const grouped = groupInteger(value);
  return grouped === undefined ? EMPTY : `${grouped}원`;
}

export function formatQuantity(value: string | null | undefined) {
  const grouped = groupInteger(value);
  return grouped === undefined ? EMPTY : `${grouped}좌`;
}

// 비율은 0~1 문자열로 주고받고 화면만 %로 보여 준다. 부동소수점을 거치지 않도록 문자열 자리만 옮긴다.
export function rateToPercent(rate: string | null | undefined) {
  if (rate == null || !RATE.test(rate)) return EMPTY;
  const [integer, fraction = ""] = rate.split(".");
  const padded = fraction.padEnd(2, "0");
  const whole = BigInt(integer + padded.slice(0, 2)).toString();
  const rest = padded.slice(2).replace(/0+$/, "");
  return `${rest ? `${whole}.${rest}` : whole}%`;
}

export function percentToRate(percent: string) {
  const text = percent.trim();
  if (!PERCENT.test(text)) return undefined;
  const [integer, fraction = ""] = text.split(".");
  const value = BigInt(integer);
  if (value > PERCENT_MAX) return undefined;
  if (value === PERCENT_MAX && /[1-9]/.test(fraction)) return undefined;
  const padded = integer.padStart(3, "0");
  const whole = BigInt(padded.slice(0, -2)).toString();
  const decimals = (padded.slice(-2) + fraction).replace(/0+$/, "");
  return decimals ? `${whole}.${decimals}` : whole;
}

export function formatWonShort(value: string | null | undefined) {
  if (value == null || !INTEGER.test(value)) return EMPTY;
  const amount = BigInt(value);
  const abs = amount < ZERO ? -amount : amount;
  const sign = amount < ZERO ? "−" : "";
  if (abs % EOK === ZERO) return `${sign}${abs / EOK}억원`;
  if (abs % MAN === ZERO)
    return `${sign}${(abs / MAN).toLocaleString("ko-KR")}만원`;
  return `${sign}${abs.toLocaleString("ko-KR")}원`;
}

const DIGITS = /^\d+$/;
const UINT256_MAX = BigInt(2) ** BigInt(256) - BigInt(1);

// 증권 수량은 체인에서 uint256이라 서버도 2^256-1을 넘는 값을 거절한다.
export function isWithinUint256(value: string) {
  return DIGITS.test(value) && BigInt(value) <= UINT256_MAX;
}

const HUNDRED = BigInt(100);

// 달성률처럼 정수 문자열끼리의 백분율. 소수점 아래는 버린다. 분모가 0이거나 형식이 틀리면 표시하지 않는다.
export function ratioPercent(
  part: string | null | undefined,
  whole: string | null | undefined,
) {
  if (part == null || whole == null) return undefined;
  if (!DIGITS.test(part) || !DIGITS.test(whole)) return undefined;
  const denominator = BigInt(whole);
  if (denominator === ZERO) return undefined;
  return (BigInt(part) * HUNDRED) / denominator;
}

export function formatPercent(value: bigint | undefined) {
  return value === undefined ? EMPTY : `${value.toString()}%`;
}
