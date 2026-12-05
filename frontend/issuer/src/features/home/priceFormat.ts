import { DEMO_LIVE } from "./demoData";

const ZERO = BigInt(0);
const HUNDRED = BigInt(100);
const BASIS_POINTS = BigInt(10000);

export const group = (value: bigint) => value.toLocaleString("ko-KR");

// 발행가 대비 등락률을 소수 둘째 자리까지 버림으로 보여 준다.
export function formatChange(price: bigint, withSign = true) {
  const diff = price - DEMO_LIVE.issuePrice;
  const abs = diff < ZERO ? -diff : diff;
  const basisPoints = (abs * BASIS_POINTS) / DEMO_LIVE.issuePrice;
  const sign = !withSign ? "" : diff < ZERO ? "−" : diff > ZERO ? "+" : "";
  return `${sign}${basisPoints / HUNDRED}.${String(basisPoints % HUNDRED).padStart(2, "0")}%`;
}

export function formatDiff(price: bigint) {
  const diff = price - DEMO_LIVE.issuePrice;
  const abs = diff < ZERO ? -diff : diff;
  return `${diff < ZERO ? "−" : "+"}${group(abs)}원`;
}
