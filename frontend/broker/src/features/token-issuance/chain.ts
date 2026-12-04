// 시연용 체인 값 생성. 실제 Ethereum Sepolia 트랜잭션이 아니며, 같은 입력에는 항상 같은 값을 돌려준다.
// 실제 연동 시 이 파일의 함수를 온체인 조회 결과(컨트랙트 주소, 트랜잭션 해시, 블록번호)로 바꾼다.
import type { LedgerEntry } from "./types";

/** 문자열에서 재현 가능한 32비트 값을 만든다. */
function hash32(text: string, seed: number): number {
  let h = 0x811c9dc5 ^ seed;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

function hex(text: string, length: number): string {
  let out = "";
  for (let i = 0; out.length < length; i += 1)
    out += hash32(text, i + 1)
      .toString(16)
      .padStart(8, "0");
  return out.slice(0, length);
}

/** 같은 입력에는 항상 같은 시연용 16진수 문자열(해시 대용). 실제 연동 때 keccak256 결과로 바꾼다. */
export function mockHash(text: string, length: number): string {
  return `0x${hex(text, length)}`;
}

export function tokenAddressOf(productNo: string): string {
  return `0x${hex(`token:${productNo}`, 40)}`;
}

export function txHashOf(operationId: string): string {
  return `0x${hex(`tx:${operationId}`, 64)}`;
}

export function blockNumberOf(operationId: string): number {
  return 5_432_198 + (hash32(operationId, 7) % 4_000);
}

/** 0x7a3f…c9e4 처럼 줄여서 보여 준다. */
export function shorten(value: string): string {
  return value.length > 14 ? `${value.slice(0, 6)}…${value.slice(-4)}` : value;
}

const SURNAMES = [
  "김",
  "이",
  "박",
  "최",
  "정",
  "강",
  "조",
  "윤",
  "장",
  "임",
  "한",
  "오",
  "서",
  "신",
  "권",
];
const GIVEN = [
  "민",
  "서",
  "지",
  "현",
  "준",
  "우",
  "예",
  "도",
  "하",
  "수",
  "윤",
  "진",
  "은",
  "태",
  "연",
];

/** 권리자 수: 발행 좌수에 비례하되 10~150명 사이 */
export function holdersFor(units: string): number {
  const value = Number(units);
  return Math.min(150, Math.max(10, Math.round(value / 100)));
}

/** 고객계좌부 최초 기재 내역. 합계가 발행 좌수와 정확히 같도록 나머지는 앞 계좌부터 1좌씩 더한다. */
export function ledgerFor(
  productNo: string,
  units: string,
  holders: number,
): LedgerEntry[] {
  const total = BigInt(units);
  const count = BigInt(holders);
  const base = total / count;
  const remainder = Number(total % count);
  return Array.from({ length: holders }, (_, index) => ({
    accountNo: `ACC-${productNo.slice(-4)}-${String(index + 1).padStart(4, "0")}`,
    investorName: `${SURNAMES[hash32(`${productNo}:s:${index}`, 3) % SURNAMES.length]}*${GIVEN[hash32(`${productNo}:g:${index}`, 5) % GIVEN.length]}`,
    units: (base + BigInt(index < remainder ? 1 : 0)).toString(),
  }));
}

export function ledgerTotal(entries: LedgerEntry[]): string {
  return entries
    .reduce((sum, entry) => sum + BigInt(entry.units), BigInt(0))
    .toString();
}

const dotFormat = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Seoul",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
});

/** 시안 표기: 2026.12.10 */
export function dotDate(iso: string): string {
  return dotFormat.format(new Date(iso)).slice(0, 10).replaceAll("-", ".");
}

/** 시안 표기: 2026.12.10 14:32:10 */
export function dotDateTime(iso: string): string {
  return `${dotDate(iso)} ${dotFormat.format(new Date(iso)).slice(11, 19)}`;
}

/** 계좌·기관 식별자에서 만든 모의 지갑 주소 */
export function addressOf(seed: string): string {
  return `0x${hex(`addr:${seed}`, 40)}`;
}
