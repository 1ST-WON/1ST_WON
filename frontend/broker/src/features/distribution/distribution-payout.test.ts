import assert from "node:assert/strict";
import { test } from "node:test";
import {
  ROUND_CHANGED_MESSAGE,
  confirmRoundPayment,
  countRounds,
  displayOf,
  executePayout,
  getRoundRow,
  incompleteRoundsOf,
  receivePayoutRequest,
  searchRounds,
} from "@/features/distribution/store";
import { TABS_PAYOUT } from "@/features/distribution/tabs";
import type { DistributionRound } from "@/features/distribution/types";
import {
  ACTOR,
  APPLICATION_ID,
  NOW,
  approved,
  calc,
  failsWith,
  query,
  rawState,
  resetState,
} from "./test-helpers";

function calculated(funds = "10000000"): DistributionRound {
  resetState();
  return calc(approved().id, funds);
}

function confirmed(funds = "10000000"): DistributionRound {
  const round = calculated(funds);
  confirmRoundPayment(round.id, round.version, ACTOR, NOW);
  return round;
}

function requested(funds = "10000000"): string {
  const round = confirmed(funds);
  receivePayoutRequest(round.id, round.investorTotalWon, NOW);
  return round.id;
}

function payoutRequestIdOf(roundId: string): string {
  return getRoundRow(roundId)!.payout!.payoutRequestId;
}

function withStatus(
  base: DistributionRound,
  id: string,
  status: DistributionRound["status"],
): DistributionRound {
  const clone: DistributionRound = {
    ...base,
    id,
    status,
    history: [],
    confirmedAt: status === "CALCULATED" ? undefined : NOW,
  };
  rawState().rounds.push(clone);
  return clone;
}

function idsOf(tab?: string): string[] {
  return searchRounds(query({ tab }), "payout").items.map(
    (row) => row.round.id,
  );
}

test("P1: 탭은 산정 완료 / 지급 전 / 지급 완료 순이다", () => {
  assert.deepEqual(
    TABS_PAYOUT.map((tab) => tab.label),
    ["산정 완료", "지급 전", "지급 완료"],
  );
});

test("P2: 탭은 각자의 상태만 보여 주고 보류는 전체 탭에만 나온다", () => {
  const base = calculated();
  const confirmedRound = withStatus(base, "DST-2026-0002", "CONFIRMED");
  const completed = withStatus(base, "DST-2026-0003", "COMPLETED");
  const hold = withStatus(base, "DST-2026-0004", "ON_HOLD");
  assert.deepEqual(idsOf("calculated"), [base.id]);
  assert.deepEqual(idsOf("confirmed"), [confirmedRound.id]);
  assert.deepEqual(idsOf("completed"), [completed.id]);
  assert.equal(idsOf().length, 4);
  assert.ok(idsOf().includes(hold.id));
  for (const tab of ["calculated", "confirmed", "completed"])
    assert.ok(!idsOf(tab).includes(hold.id));
});

test("P3: 상태 표시는 요청 ID와 지급 예정액으로 나뉜다", () => {
  const base = calculated();
  assert.equal(displayOf(base), "CALCULATED");
  const confirmedRound = { ...base, status: "CONFIRMED" as const };
  assert.equal(displayOf(confirmedRound), "AWAITING_REQUEST");
  confirmRoundPayment(base.id, base.version, ACTOR, NOW);
  receivePayoutRequest(base.id, base.investorTotalWon, NOW);
  assert.equal(
    displayOf(base, getRoundRow(base.id)!.payout),
    "REQUEST_RECEIVED",
  );
  const done = { ...base, status: "COMPLETED" as const };
  assert.equal(displayOf(done), "COMPLETED");
  assert.equal(displayOf({ ...done, investorTotalWon: "0" }), "NO_PAYOUT");
  assert.equal(displayOf({ ...base, status: "ON_HOLD" }), "ON_HOLD");
});

test("P4: 탭별 건수와 상품명·기업명 검색", () => {
  const base = calculated();
  withStatus(base, "DST-2026-0002", "CONFIRMED");
  withStatus(base, "DST-2026-0003", "ON_HOLD");
  const counts = countRounds(query(), "payout");
  assert.deepEqual(
    [counts.ALL, counts.calculated, counts.confirmed, counts.completed],
    [3, 1, 1, 0],
  );
  const row = getRoundRow(base.id)!;
  const byTitle = searchRounds(query({ title: row.listingName }), "payout");
  assert.equal(byTitle.totalCount, 3);
  const byCompany = searchRounds(
    query({ company: row.application.company.name }),
    "payout",
  );
  assert.equal(byCompany.totalCount, 3);
  assert.equal(
    searchRounds(query({ title: "없는 상품" }), "payout").totalCount,
    0,
  );
});

test("P5: 확정 전 회차는 분배 확정일 조건에서 빠지고 확정일은 비어 있다", () => {
  const round = calculated();
  assert.equal(round.confirmedAt, undefined);
  assert.deepEqual(idsOf(), [round.id]);
  const dated = { from: "2000-01-01" };
  assert.equal(searchRounds(query(dated), "payout").totalCount, 0);
  assert.equal(countRounds(query(dated), "payout").ALL, 0);
  confirmRoundPayment(round.id, round.version, ACTOR, NOW);
  const day = { from: "2026-12-01", to: "2026-12-01" };
  assert.equal(searchRounds(query(day), "payout").totalCount, 1);
});

test("P6: 지급 금액을 확정하면 상태·버전·시각·이력이 바뀐다", () => {
  const round = calculated();
  const before = round.version;
  confirmRoundPayment(round.id, before, ACTOR, NOW);
  assert.equal(round.status, "CONFIRMED");
  assert.equal(round.version, before + 1);
  assert.equal(round.confirmedAt, NOW);
  assert.equal(round.confirmedBy, ACTOR);
  assert.equal(round.history.at(-1)?.action, "지급 금액 확정");
  assert.equal(getRoundRow(round.id)!.display, "AWAITING_REQUEST");
});

test("P7: 오래된 버전으로 확정하면 거절되고 상태가 그대로다", () => {
  const round = calculated();
  assert.throws(
    () => confirmRoundPayment(round.id, round.version + 1, ACTOR, NOW),
    (error: unknown) =>
      failsWith("DST-409")(error) &&
      (error as Error).message === ROUND_CHANGED_MESSAGE,
  );
  assert.equal(round.status, "CALCULATED");
  assert.equal(round.version, 1);
  assert.equal(round.history.length, 0);
});

test("P8: 이미 확정한 회차를 다시 확정하면 거절되고 이력이 늘지 않는다", () => {
  const round = calculated();
  const oldVersion = round.version;
  confirmRoundPayment(round.id, oldVersion, ACTOR, NOW);
  const length = round.history.length;
  assert.throws(
    () => confirmRoundPayment(round.id, oldVersion, ACTOR, NOW),
    failsWith("DST-409"),
  );
  assert.throws(
    () => confirmRoundPayment(round.id, round.version, ACTOR, NOW),
    failsWith("DST-409"),
  );
  assert.equal(round.history.length, length);
});

test("P9: 확정 전이 아닌 회차는 확정할 수 없다", () => {
  const base = calculated();
  for (const status of ["CONFIRMED", "COMPLETED", "ON_HOLD"] as const) {
    const round = withStatus(base, `DST-X-${status}`, status);
    assert.throws(
      () => confirmRoundPayment(round.id, round.version, ACTOR, NOW),
      failsWith("DST-409"),
      status,
    );
    assert.equal(round.status, status);
  }
});

test("P10: 지급 실행하면 모든 대상 계좌가 한 번에 지급되고 회차가 완료된다", () => {
  const id = requested();
  executePayout(id, payoutRequestIdOf(id), ACTOR, NOW);
  const row = getRoundRow(id)!;
  assert.equal(row.round.status, "COMPLETED");
  assert.equal(row.display, "COMPLETED");
  assert.ok(row.payout!.items.length > 0);
  assert.ok(
    row.payout!.items.every((item) => item.status === "PAID" && item.ref),
  );
  assert.equal(row.paidWon, BigInt(row.round.investorTotalWon));
  assert.equal(row.unpaidWon, BigInt(0));
  assert.equal(row.round.history.at(-1)?.action, "지급 완료");
});

test("P11: 요청이 없거나 확정 전이면 지급 실행이 거절된다", () => {
  const round = calculated();
  assert.throws(
    () => executePayout(round.id, "PRQ-NONE", ACTOR, NOW),
    failsWith("DST-409"),
  );
  confirmRoundPayment(round.id, round.version, ACTOR, NOW);
  assert.throws(
    () => executePayout(round.id, "PRQ-NONE", ACTOR, NOW),
    failsWith("DST-422"),
  );
  receivePayoutRequest(round.id, round.investorTotalWon, NOW);
  assert.throws(
    () => executePayout(round.id, "PRQ-OTHER", ACTOR, NOW),
    failsWith("DST-409"),
  );
  assert.equal(round.status, "CONFIRMED");
});

test("P12: 지급 완료 회차를 다시 실행해도 지급이 두 번 기록되지 않는다", () => {
  const id = requested();
  const requestId = payoutRequestIdOf(id);
  executePayout(id, requestId, ACTOR, NOW);
  const row = getRoundRow(id)!;
  const length = row.round.history.length;
  const paidAt = row.payout!.items[0].paidAt;
  assert.throws(
    () => executePayout(id, requestId, ACTOR, "2026-12-02T00:00:00.000Z"),
    failsWith("DST-409"),
  );
  assert.equal(getRoundRow(id)!.round.history.length, length);
  assert.equal(getRoundRow(id)!.payout!.items[0].paidAt, paidAt);
});

test("P13: 투자자 지급 예정액이 0원이면 산정과 동시에 지급 대상 없음으로 완료된다", () => {
  const round = calculated("1");
  assert.equal(round.investorTotalWon, "0");
  assert.equal(round.status, "COMPLETED");
  assert.equal(getRoundRow(round.id)!.display, "NO_PAYOUT");
  assert.equal(round.history.length, 0);
  assert.throws(
    () => confirmRoundPayment(round.id, round.version, ACTOR, NOW),
    failsWith("DST-409"),
  );
  assert.throws(
    () => receivePayoutRequest(round.id, "0", NOW),
    failsWith("DST-409"),
  );
  assert.deepEqual(idsOf("completed"), [round.id]);
});

test("지급 요청은 확정된 회차만 받고 같은 요청은 한 번만 만든다", () => {
  const round = calculated();
  assert.throws(
    () => receivePayoutRequest(round.id, round.investorTotalWon, NOW),
    failsWith("DST-409"),
  );
  confirmRoundPayment(round.id, round.version, ACTOR, NOW);
  const first = receivePayoutRequest(round.id, round.investorTotalWon, NOW);
  const again = receivePayoutRequest(round.id, round.investorTotalWon, NOW);
  assert.equal(again.replayed, true);
  assert.equal(again.request.payoutRequestId, first.request.payoutRequestId);
  assert.throws(
    () => receivePayoutRequest(round.id, "1", NOW),
    failsWith("DST-409"),
  );
  assert.equal(
    round.history.filter((entry) => entry.action === "지급 요청 접수").length,
    1,
  );
});

test("P15: 처리 이력은 확정, 요청 접수, 지급 완료 순으로 쌓인다", () => {
  const id = requested();
  executePayout(id, payoutRequestIdOf(id), ACTOR, NOW);
  assert.deepEqual(
    getRoundRow(id)!.round.history.map((entry) => entry.action),
    ["지급 금액 확정", "지급 요청 접수", "지급 완료"],
  );
});

test("P17: 분배금을 산정하면 산정 완료 회차가 만들어진다", () => {
  const round = calculated();
  assert.equal(round.status, "CALCULATED");
  assert.equal(round.version, 1);
  assert.equal(round.calculatedAt, NOW);
  assert.deepEqual(idsOf("calculated"), [round.id]);
});

test("사업 종료 확인: 지급이 끝나지 않은 회차만 미완료로 센다", () => {
  const round = calculated();
  assert.equal(incompleteRoundsOf(APPLICATION_ID).length, 1);
  confirmRoundPayment(round.id, round.version, ACTOR, NOW);
  receivePayoutRequest(round.id, round.investorTotalWon, NOW);
  executePayout(round.id, payoutRequestIdOf(round.id), ACTOR, NOW);
  assert.equal(incompleteRoundsOf(APPLICATION_ID).length, 0);
});

test("P18: 17자리 지급액도 정밀도 손실 없이 처리된다", () => {
  const id = requested("12345678901234567");
  executePayout(id, payoutRequestIdOf(id), ACTOR, NOW);
  const row = getRoundRow(id)!;
  assert.equal(row.paidWon.toString(), row.round.investorTotalWon);
  assert.equal(
    BigInt(row.round.investorTotalWon) + BigInt(row.round.companyWon),
    BigInt("12345678901234567"),
  );
});
