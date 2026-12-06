import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import {
  SETTLE_DELAYS_MS,
  SETTLE_TIME_LIMIT_MS,
  startSettle,
  type SettlePhase,
} from "./settle";

const flush = () => new Promise((resolve) => setImmediate(resolve));

function fakeTimers(t: TestContext) {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 0 });
  return async (ms: number) => {
    t.mock.timers.tick(ms);
    await flush();
  };
}

test("반영되지 않으면 1·2·3·5·8초 간격으로 다섯 번 묻고 멈춘 뒤 다시 확인 상태가 된다", async (t) => {
  // given
  const advance = fakeTimers(t);
  const askedAt: number[] = [];
  const phases: SettlePhase[] = [];
  startSettle({
    check: async () => {
      askedAt.push(Date.now());
      return false;
    },
    isActive: () => true,
    onPhase: (phase) => phases.push(phase),
  });

  // when
  for (const delay of SETTLE_DELAYS_MS) await advance(delay);
  await advance(60_000);

  // then
  assert.deepEqual(askedAt, [1_000, 3_000, 6_000, 11_000, 19_000]);
  assert.deepEqual(phases, ["waiting", "gave-up"]);
});

test("반영되면 남은 횟수와 관계없이 바로 멈춘다", async (t) => {
  // given
  const advance = fakeTimers(t);
  let asked = 0;
  const phases: SettlePhase[] = [];
  startSettle({
    check: async () => ++asked === 2,
    isActive: () => true,
    onPhase: (phase) => phases.push(phase),
  });

  // when
  await advance(1_000);
  await advance(2_000);
  await advance(60_000);

  // then
  assert.equal(asked, 2);
  assert.deepEqual(phases, ["waiting", "idle"]);
});

test("조회가 끝나지 않아도 시작 20초에 마감하고 늦게 온 결과는 버린다", async (t) => {
  // given
  const advance = fakeTimers(t);
  const late = Promise.withResolvers<boolean>();
  const phases: SettlePhase[] = [];
  startSettle({
    check: () => late.promise,
    isActive: () => true,
    onPhase: (phase) => phases.push(phase),
  });

  // when
  await advance(SETTLE_TIME_LIMIT_MS);
  late.resolve(true);
  await advance(0);

  // then
  assert.deepEqual(phases, ["waiting", "gave-up"]);
});

test("기다리는 중 세션이 끝나면 다음 차례를 묻지 않고 상태도 알리지 않는다", async (t) => {
  // given
  const advance = fakeTimers(t);
  let active = true;
  let asked = 0;
  const phases: SettlePhase[] = [];
  startSettle({
    check: async () => {
      asked++;
      return false;
    },
    isActive: () => active,
    onPhase: (phase) => phases.push(phase),
  });
  await advance(1_000);

  // when
  active = false;
  await advance(60_000);

  // then
  assert.equal(asked, 1);
  assert.deepEqual(phases, ["waiting"]);
});

test("조회 중에 세션이 끝나면 그 결과를 버린다", async (t) => {
  // given
  const advance = fakeTimers(t);
  let active = true;
  const phases: SettlePhase[] = [];
  startSettle({
    check: async () => {
      active = false;
      return true;
    },
    isActive: () => active,
    onPhase: (phase) => phases.push(phase),
  });

  // when
  await advance(1_000);

  // then
  assert.deepEqual(phases, ["waiting"]);
});
