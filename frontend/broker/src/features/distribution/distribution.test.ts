import assert from "node:assert/strict";
import { test } from "node:test";
import {
  approveReport,
  countReports,
  getReportRow,
  rejectReport,
  searchReports,
  searchRounds,
} from "@/features/distribution/store";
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
  submit,
} from "./test-helpers";
import { parseDistQuery } from "@/features/distribution/tabs";
import {
  REASON_MAX,
  type PerformanceReport,
} from "@/features/distribution/types";
import { kstLocalInputToIso } from "@/shared/lib/datetime";
import { isValidWonAmount } from "@/shared/lib/money";

function statusesOf(tab?: string): string[] {
  return searchReports(query({ tab })).items.map((row) => row.report.status);
}

test("시드: 반려 → 재제출 → 승인 → 산정 흐름이 만들어진다", () => {
  const { reports, rounds } = rawState();
  const mine = reports
    .filter((report) => report.applicationId === APPLICATION_ID)
    .sort((a, b) => a.version - b.version);
  assert.deepEqual(
    mine.map((report) => report.status),
    ["REJECTED", "APPROVED"],
  );
  assert.equal(rounds.length, 1);
  assert.equal(rounds[0].reportId, mine[1].id);
  assert.equal(rounds[0].status, "CALCULATED");
  const calculated = searchRounds(query({ tab: "calculated" }), "payout").items;
  assert.ok(calculated.some((row) => row.round.id === rounds[0].id));
});

test("A1·A2: 전체 조회와 상태 탭", () => {
  resetState();
  const rejected = submit();
  rejectReport(rejected.id, "증빙 부족", ACTOR, NOW);
  const approvedReport = submit();
  approveReport(approvedReport.id, ACTOR, NOW);
  assert.deepEqual(statusesOf(), ["APPROVED"]);
  assert.deepEqual(statusesOf("approved"), ["APPROVED"]);
  assert.deepEqual(statusesOf("submitted"), []);
  assert.deepEqual(statusesOf("rejected"), []);
});

test("A2: 심사 대기·반려 탭은 각자의 상태만 보인다", () => {
  const state = resetState();
  const first = submit();
  rejectReport(first.id, "증빙 부족", ACTOR, NOW);
  assert.deepEqual(statusesOf("rejected"), ["REJECTED"]);
  state.reports.length = 0;
  submit();
  assert.deepEqual(statusesOf("submitted"), ["SUBMITTED"]);
  assert.deepEqual(statusesOf("approved"), []);
  const counts = countReports(query());
  assert.deepEqual(
    [counts.ALL, counts.submitted, counts.approved, counts.rejected],
    [1, 1, 0, 0],
  );
});

test("A4: 예전 검토 중 데이터는 전체 탭에만 보인다", () => {
  const state = resetState();
  const report = submit();
  state.reports.find((item) => item.id === report.id)!.status = "REVIEWING";
  assert.deepEqual(statusesOf(), ["REVIEWING"]);
  for (const tab of ["submitted", "approved", "rejected"])
    assert.deepEqual(statusesOf(tab), []);
});

test("A5: 분배금을 산정해도 보고서는 승인 탭에 남는다", () => {
  resetState();
  const report = approved();
  calc(report.id, "1000000");
  assert.deepEqual(statusesOf("approved"), ["APPROVED"]);
});

test("A6: 없는 탭 값은 전체로 처리한다", () => {
  assert.equal(
    parseDistQuery("report", { tab: "confirmed" }).query.tab,
    undefined,
  );
  assert.equal(
    parseDistQuery("report", { tab: "reviewing" }).query.tab,
    undefined,
  );
  assert.equal(
    parseDistQuery("report", { tab: "approved" }).query.tab,
    "approved",
  );
});

test("B1: 심사 대기 보고서를 승인하면 시각·직원·이력이 남는다", () => {
  resetState();
  const report = submit();
  approveReport(report.id, ACTOR, NOW);
  const found = getReportRow(report.id)!.report;
  assert.equal(found.status, "APPROVED");
  assert.equal(found.decidedAt, NOW);
  assert.equal(found.decidedBy, ACTOR);
  assert.equal(found.history.at(-1)?.action, "실적보고 승인");
});

test("B2: 반려하면 사유와 시각이 기록되고 사유 앞뒤 공백은 잘린다", () => {
  resetState();
  const report = submit();
  rejectReport(report.id, "  증빙 부족  ", ACTOR, NOW);
  const found = getReportRow(report.id)!.report;
  assert.equal(found.status, "REJECTED");
  assert.equal(found.rejectReason, "증빙 부족");
  assert.equal(found.decidedAt, NOW);
});

test("B3: 반려 사유가 공백이거나 길면 상태가 바뀌지 않는다", () => {
  resetState();
  const report = submit();
  for (const reason of ["", "   ", "가".repeat(REASON_MAX + 1)]) {
    assert.throws(
      () => rejectReport(report.id, reason, ACTOR, NOW),
      failsWith("DST-004"),
    );
  }
  assert.equal(getReportRow(report.id)!.report.status, "SUBMITTED");
  rejectReport(report.id, "가".repeat(REASON_MAX), ACTOR, NOW);
  assert.equal(getReportRow(report.id)!.report.status, "REJECTED");
});

test("B4: 이미 승인한 보고서를 다시 승인하면 상태와 이력이 그대로다", () => {
  resetState();
  const report = approved();
  const before = getReportRow(report.id)!.report.history.length;
  assert.throws(
    () => approveReport(report.id, ACTOR, NOW),
    failsWith("DST-409"),
  );
  const after = getReportRow(report.id)!.report;
  assert.equal(after.status, "APPROVED");
  assert.equal(after.history.length, before);
});

test("B5: 승인한 보고서를 반려할 수 없고, 반려한 보고서를 승인할 수 없다", () => {
  resetState();
  const first = approved();
  assert.throws(
    () => rejectReport(first.id, "사유", ACTOR, NOW),
    failsWith("DST-409"),
  );
  resetState();
  const second = submit();
  rejectReport(second.id, "사유", ACTOR, NOW);
  assert.throws(
    () => approveReport(second.id, ACTOR, NOW),
    failsWith("DST-409"),
  );
});

test("B5: 예전 검토 중 보고서는 승인·반려할 수 없다", () => {
  const state = resetState();
  const report = submit();
  state.reports.find((item) => item.id === report.id)!.status = "REVIEWING";
  assert.throws(
    () => approveReport(report.id, ACTOR, NOW),
    failsWith("DST-409"),
  );
  assert.throws(
    () => rejectReport(report.id, "사유", ACTOR, NOW),
    failsWith("DST-409"),
  );
});

test("B7: 없는 보고서는 찾을 수 없다", () => {
  resetState();
  assert.throws(
    () => approveReport("PRF-0000-0000", ACTOR, NOW),
    failsWith("DST-404"),
  );
  assert.throws(
    () => rejectReport("PRF-0000-0000", "사유", ACTOR, NOW),
    failsWith("DST-404"),
  );
});

test("C1·D2: 산정하면 입력한 기준 시각·재원이 그대로 남고 기업 귀속액이 계산된다", () => {
  resetState();
  const report = approved();
  const round = calc(report.id, "10000000", "2026-12-03T09:30:00Z");
  assert.equal(round.baseAt, "2026-12-03T09:30:00Z");
  assert.equal(round.baseDate, "2026-12-03");
  assert.equal(round.fundsWon, "10000000");
  assert.equal(
    BigInt(round.companyWon),
    BigInt(round.fundsWon) - BigInt(round.investorTotalWon),
  );
  assert.equal(getReportRow(report.id)!.round?.id, round.id);
  assert.equal(round.status, "CALCULATED");
  const calculated = searchRounds(query({ tab: "calculated" }), "payout").items;
  assert.ok(calculated.some((row) => row.round.id === round.id));
});

test("C3: 재원이 작아 투자자 합계가 0원이면 재원 전부가 기업 귀속액이다", () => {
  resetState();
  const round = calc(approved().id, "1");
  assert.equal(round.investorTotalWon, "0");
  assert.equal(round.companyWon, "1");
});

test("C4: 계좌별 금액은 버림이고 나머지는 기업 귀속액에 들어간다", () => {
  resetState();
  const funds = "1000001";
  const round = calc(approved().id, funds);
  const total = round.items.reduce(
    (sum, item) => sum + BigInt(item.amountWon),
    BigInt(0),
  );
  assert.equal(total.toString(), round.investorTotalWon);
  assert.equal(total + BigInt(round.companyWon), BigInt(funds));
  const exactShare =
    (BigInt(funds) * BigInt(round.investorShareBp)) / BigInt(10_000);
  assert.ok(total <= exactShare);
  assert.ok(BigInt(round.companyWon) >= BigInt(funds) - exactShare);
});

test("C5: 재원이 정수가 아니면 산정되지 않는다", () => {
  resetState();
  const report = approved();
  for (const amount of ["", "-1", "1.5", "abc", "1,000", " 10", "01"]) {
    assert.throws(() => calc(report.id, amount), failsWith("DST-002"), amount);
  }
  assert.equal(rawState().rounds.length, 0);
  for (const amount of ["", "0", "-1", "1.5", "abc"])
    assert.equal(isValidWonAmount(amount), false, amount);
});

test("C6: 기준 시각이 올바르지 않으면 산정되지 않는다", () => {
  resetState();
  const report = approved();
  for (const recordAt of ["", "어제", "2026-13-45"])
    assert.throws(
      () => calc(report.id, "1000", recordAt),
      failsWith("DST-001"),
    );
  assert.equal(rawState().rounds.length, 0);
  assert.equal(kstLocalInputToIso(""), null);
  assert.equal(kstLocalInputToIso("2026-12-03"), null);
  assert.equal(kstLocalInputToIso("2026-12-03T09:30"), "2026-12-03T00:30:00Z");
});

test("C8: 같은 보고서를 두 번 산정하면 회차는 하나뿐이다", () => {
  resetState();
  const report = approved();
  calc(report.id, "1000000");
  assert.throws(() => calc(report.id, "1000000"), failsWith("DST-409"));
  assert.equal(rawState().rounds.length, 1);
});

test("C9: 같은 사업의 다른 버전으로 다시 산정할 수 없다", () => {
  const state = resetState();
  const first = approved();
  calc(first.id, "1000000");
  const other: PerformanceReport = {
    ...first,
    id: "PRF-2026-9999",
    version: 2,
    history: [],
  };
  state.reports.push(other);
  assert.throws(() => calc(other.id, "1000000"), failsWith("DST-409"));
  assert.equal(state.rounds.length, 1);
});

test("C10: 심사 대기·반려 보고서는 산정할 수 없다", () => {
  resetState();
  const waiting = submit();
  assert.throws(() => calc(waiting.id, "1000000"), failsWith("DST-409"));
  rejectReport(waiting.id, "사유", ACTOR, NOW);
  assert.throws(() => calc(waiting.id, "1000000"), failsWith("DST-409"));
  assert.equal(rawState().rounds.length, 0);
});

test("C11: 기준 시각에 권리자가 없으면 회차가 생기지 않는다", () => {
  const state = resetState();
  const report = approved();
  state.reports.find((item) => item.id === report.id)!.listingCode = "NONE";
  assert.throws(() => calc(report.id, "1000000"), failsWith("DST-422"));
  assert.equal(state.rounds.length, 0);
});

test("C13: 17자리 재원도 정밀도 손실 없이 계산된다", () => {
  resetState();
  const funds = "12345678901234567";
  const round = calc(approved().id, funds);
  assert.equal(round.fundsWon, funds);
  assert.equal(
    BigInt(round.investorTotalWon) + BigInt(round.companyWon),
    BigInt(funds),
  );
  assert.equal(isValidWonAmount("1".repeat(18)), true);
  assert.equal(isValidWonAmount("1".repeat(19)), false);
});

test("확정 질문: 서버는 재원 0원과 미래·제출 이전 기준 시각을 막지 않는다", () => {
  resetState();
  const zero = calc(approved().id, "0", "2020-01-01T00:00:00Z");
  assert.equal(zero.investorTotalWon, "0");
  assert.equal(zero.companyWon, "0");
  resetState();
  const future = calc(approved().id, "1000", "2099-01-01T00:00:00Z");
  assert.equal(future.baseDate, "2099-01-01");
});
