import assert from "node:assert/strict";
import { test } from "node:test";
import { dateOnly, dateTime } from "./labels";

test("UTC 자정 경계 시각은 KST로 바꾸고 날짜 전용 값은 원래 날짜로 둔다", () => {
  // given
  const beforeUtcMidnight = "2026-12-05T15:05:00Z";
  const reportPeriodEnd = "2026-12-05";

  // when
  const displayed = [dateTime(beforeUtcMidnight), dateOnly(reportPeriodEnd)];

  // then
  assert.deepEqual(displayed, ["2026-12-06 00:05", "2026-12-05"]);
});
