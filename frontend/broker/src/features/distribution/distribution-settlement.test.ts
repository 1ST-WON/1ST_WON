import assert from "node:assert/strict";
import { test } from "node:test";
import {
  confirmRoundPayment,
  executePayout,
  getRoundRow,
  getSettlementRow,
  receivePayoutRequest,
  reconcile,
  searchRounds,
} from "@/features/distribution/store";
import { maskName } from "@/features/distribution/mask";
import {
  ACTOR,
  NOW,
  approved,
  calc,
  query,
  rawState,
  resetState,
} from "./test-helpers";

function calculated(funds = "10000000") {
  resetState();
  return calc(approved().id, funds);
}

function paid(funds = "10000000") {
  const round = calculated(funds);
  confirmRoundPayment(round.id, round.version, ACTOR, NOW);
  const { request } = receivePayoutRequest(
    round.id,
    round.investorTotalWon,
    NOW,
  );
  executePayout(round.id, request.payoutRequestId, ACTOR, NOW);
  return round;
}

function stringify(value: unknown): string {
  return JSON.stringify(value, (_key, item: unknown) =>
    typeof item === "bigint" ? item.toString() : item,
  );
}

test("S1: 정산 요약 금액은 회차 데이터와 맞는다", () => {
  const round = calculated();
  const row = getSettlementRow(round.id)!;
  assert.equal(row.round.fundsWon, "10000000");
  assert.equal(
    BigInt(row.round.investorTotalWon) + BigInt(row.round.companyWon),
    BigInt(row.round.fundsWon),
  );
  assert.equal(row.round.items.length, round.items.length);
  assert.equal(row.round.totalUnits, round.totalUnits);
  assert.equal(row.round.baseAt, round.baseAt);
});

test("S2: 지급 완료 회차는 모두 완료이고 참조번호가 있다", () => {
  const round = paid();
  const row = getSettlementRow(round.id)!;
  assert.ok(row.payout!.items.length > 0);
  assert.ok(
    row.payout!.items.every((item) => item.status === "PAID" && item.ref),
  );
  assert.equal(row.paidWon, BigInt(row.round.investorTotalWon));
  assert.equal(row.unpaidWon, BigInt(0));
});

test("S3: 지급 요청 전에는 계좌별 지급 결과와 검증 대상이 없다", () => {
  const round = calculated();
  const row = getSettlementRow(round.id)!;
  assert.equal(row.payout, undefined);
  assert.equal(row.checks, undefined);
  assert.ok(row.round.items.length > 0);
  assert.equal(row.display, "CALCULATED");
});

test("S4: 지급 대상 없음 회차는 금액이 0원이고 검증 대상이 없다", () => {
  const round = calculated("1");
  const row = getSettlementRow(round.id)!;
  assert.equal(row.display, "NO_PAYOUT");
  assert.equal(row.paidWon, BigInt(0));
  assert.equal(row.unpaidWon, BigInt(0));
  assert.equal(row.checks, undefined);
});

test("S5: 지급 요청만 있고 아직 지급 전이면 참조번호가 없어도 검증이 동작한다", () => {
  const round = calculated();
  confirmRoundPayment(round.id, round.version, ACTOR, NOW);
  receivePayoutRequest(round.id, round.investorTotalWon, NOW);
  const row = getSettlementRow(round.id)!;
  assert.ok(row.payout!.items.every((item) => item.ref === undefined));
  assert.equal(row.checks?.length, 3);
  assert.equal(row.paidWon, BigInt(0));
});

test("S6: 정합성 확인은 통과하고 어긋나면 해당 항목만 실패한다", () => {
  const round = paid();
  const checks = reconcile(getRoundRow(round.id)!)!;
  assert.deepEqual(
    checks.map((check) => check.ok),
    [true, true, true],
  );
  const row = getRoundRow(round.id)!;
  const tampered = { ...row, paidWon: row.paidWon + BigInt(1) };
  assert.equal(
    reconcile(tampered)!.find((check) => check.id === "paid")!.ok,
    false,
  );
  assert.equal(
    reconcile(tampered)!.find((check) => check.id === "total")!.ok,
    false,
  );
  assert.equal(
    reconcile(tampered)!.find((check) => check.id === "payees")!.ok,
    true,
  );
});

test("S7: 정산 내역에는 투자자명이 가려진 값만 나간다", () => {
  const round = paid();
  const state = rawState();
  const fullName = "홍길동";
  state.rounds[0].items[0].investorName = fullName;
  const payout = state.payouts.get(round.id) as {
    items: Array<{ investorName: string }>;
  };
  payout.items[0].investorName = fullName;
  const detail = stringify(getSettlementRow(round.id));
  const list = stringify(searchRounds(query(), "settlement"));
  assert.equal(detail.includes(fullName), false);
  assert.equal(list.includes(fullName), false);
  assert.ok(detail.includes("홍*동"));
  assert.ok(stringify(searchRounds(query(), "payout")).includes(fullName));
});

test("S7: 이름 가리기는 짧은 이름과 영문 이름도 깨지지 않는다", () => {
  assert.equal(maskName("홍길동"), "홍*동");
  assert.equal(maskName("김수"), "김*");
  assert.equal(maskName("김"), "*");
  assert.equal(maskName("남궁민수"), "남**수");
  assert.equal(maskName("John"), "J**n");
  assert.equal(maskName("  "), "");
});

test("S8: 17자리 금액도 정밀도 손실 없이 검증된다", () => {
  const round = paid("12345678901234567");
  const row = getSettlementRow(round.id)!;
  assert.equal(row.paidWon.toString(), row.round.investorTotalWon);
  assert.deepEqual(
    row.checks!.map((check) => check.ok),
    [true, true, true],
  );
});
