// SEC-020 배정 · SEC-023 미달 처리 계산. 상태를 바꾸지 않는 순수 함수만 둔다.
import type { AllocationOutcome } from "./types";

export interface AllocationRequest {
  investorId: string;
  requestedUnits: string;
  /** 청약 접수 시각(투자자의 첫 청약). 잔여 좌수 배정 순서에 쓴다. */
  firstSubscribedAt: string;
}

export interface AllocationPlan {
  outcome: AllocationOutcome;
  requestedUnits: string;
  issuedUnits: string;
  allocations: Map<string, string>;
}

const ZERO = BigInt(0);
const ONE = BigInt(1);

function byReceiptOrder(a: AllocationRequest, b: AllocationRequest): number {
  if (a.firstSubscribedAt !== b.firstSubscribedAt)
    return a.firstSubscribedAt < b.firstSubscribedAt ? -1 : 1;
  return a.investorId < b.investorId ? -1 : a.investorId > b.investorId ? 1 : 0;
}

/**
 * 균등 배분.
 * - 투자자 수가 모집 좌수 이상이면 접수 시각 순으로 1좌씩 배정하고 나머지는 0좌.
 * - 아니면 모두에게 같은 몫을 주되, 신청 수량이 그보다 적으면 신청 수량만 준다.
 * - 나누고 남은 잔여 좌수는 접수 시각 순으로 1좌씩 더 배정한다(한 사람당 최대 1좌).
 */
export function equalAllocation(
  requests: AllocationRequest[],
  totalUnits: string,
): Map<string, string> {
  const supply = BigInt(totalUnits);
  const allocated = new Map<string, bigint>(
    requests.map((request) => [request.investorId, ZERO]),
  );
  const ordered = [...requests].sort(byReceiptOrder);

  if (BigInt(requests.length) >= supply) {
    ordered
      .slice(0, Number(supply))
      .forEach((request) => allocated.set(request.investorId, ONE));
    return toStrings(allocated);
  }

  // 1) 모두에게 같은 몫(level)을 준다. level은 Σ min(신청, level) ≤ 모집 좌수를 만족하는 가장 큰 값이다.
  //    신청 수량이 level보다 적은 투자자는 신청 수량만 받는다.
  const level = equalLevel(requests, supply);
  let remaining = supply;
  for (const request of requests) {
    const requested = BigInt(request.requestedUnits);
    const give = requested < level ? requested : level;
    allocated.set(request.investorId, give);
    remaining -= give;
  }

  // 2) 나누고 남은 잔여 좌수는 아직 신청 수량을 다 받지 못한 투자자에게 접수 시각 순으로 1좌씩 준다.
  for (const request of ordered) {
    if (remaining === ZERO) break;
    const current = allocated.get(request.investorId) ?? ZERO;
    if (current < BigInt(request.requestedUnits)) {
      allocated.set(request.investorId, current + ONE);
      remaining -= ONE;
    }
  }
  return toStrings(allocated);
}

function sumCapped(requests: AllocationRequest[], cap: bigint): bigint {
  return requests.reduce((sum, request) => {
    const requested = BigInt(request.requestedUnits);
    return sum + (requested < cap ? requested : cap);
  }, ZERO);
}

/** 이분 탐색으로 균등 몫을 구한다. */
function equalLevel(requests: AllocationRequest[], supply: bigint): bigint {
  let low = ZERO;
  let high = requests.reduce((max, request) => {
    const requested = BigInt(request.requestedUnits);
    return requested > max ? requested : max;
  }, ZERO);
  while (low < high) {
    const middle = (low + high + ONE) / BigInt(2);
    if (sumCapped(requests, middle) <= supply) low = middle;
    else high = middle - ONE;
  }
  return low;
}

function toStrings(map: Map<string, bigint>): Map<string, string> {
  return new Map(
    [...map.entries()].map(([key, value]) => [key, value.toString()]),
  );
}

/** 마감 후 배정 계획. 최소 성립 미달이면 모집 취소(전원 0좌). */
export function planAllocation(
  requests: AllocationRequest[],
  units: string,
  minUnits: string,
): AllocationPlan {
  const requested = requests.reduce(
    (sum, request) => sum + BigInt(request.requestedUnits),
    ZERO,
  );
  const supply = BigInt(units);

  if (requested < BigInt(minUnits)) {
    return {
      outcome: "FAILED",
      requestedUnits: requested.toString(),
      issuedUnits: "0",
      allocations: new Map(
        requests.map((request) => [request.investorId, "0"]),
      ),
    };
  }
  if (requested > supply) {
    return {
      outcome: "OVERSUBSCRIBED",
      requestedUnits: requested.toString(),
      issuedUnits: units,
      allocations: equalAllocation(requests, units),
    };
  }
  return {
    outcome: requested === supply ? "FULLY_SUBSCRIBED" : "PARTIAL",
    requestedUnits: requested.toString(),
    issuedUnits: requested.toString(),
    allocations: new Map(
      requests.map((request) => [request.investorId, request.requestedUnits]),
    ),
  };
}

/** 경쟁률 "3.45" (신청 좌수 ÷ 모집 좌수, 소수 둘째 자리 버림) */
export function competitionRate(requestedUnits: string, units: string): string {
  const hundredths = (BigInt(requestedUnits) * BigInt(100)) / BigInt(units);
  return `${hundredths / BigInt(100)}.${(hundredths % BigInt(100)).toString().padStart(2, "0")}`;
}
