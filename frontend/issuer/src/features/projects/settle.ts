import { useCallback, useEffect, useRef, useState } from "react";
import {
  currentIssuerSession,
  isIssuerSessionActive,
  subscribeToIssuerAccess,
} from "@/shared/api/browser-auth";

// 서버 간 편지 전달기는 양쪽 모두 5초마다 돈다. 한 번 오가면 최대 5초, 거절처럼 두 번 오가면 10초 남짓이라
// 간격을 늘려 가며 다섯 번(합 19초)까지 묻는다.
export const SETTLE_DELAYS_MS = [1_000, 2_000, 3_000, 5_000, 8_000];
// 시작(202 수신)부터 따로 재는 마감이다. 조회가 늦거나 끝나지 않아도 이때 멈추고 진행 중인 결과는 버린다.
export const SETTLE_TIME_LIMIT_MS = 20_000;

export type SettlePhase = "idle" | "waiting" | "gave-up";

export type SettleClock = {
  setTimeout: (run: () => void, ms: number) => unknown;
  clearTimeout: (timer: unknown) => void;
};

const realClock: SettleClock = {
  setTimeout: (run, ms) => setTimeout(run, ms),
  clearTimeout: (timer) => clearTimeout(timer as ReturnType<typeof setTimeout>),
};

type SettleOptions = {
  check: () => Promise<boolean>;
  isActive: () => boolean;
  onPhase: (phase: SettlePhase) => void;
  clock?: SettleClock;
};

/** 반영될 때까지 정해진 간격으로 check를 부른다. 세션이 끝나면 상태를 알리지 않고 멈춘다. 돌려준 함수로 멈춘다. */
export function startSettle({
  check,
  isActive,
  onPhase,
  clock = realClock,
}: SettleOptions) {
  let attempt = 0;
  let timer: unknown;
  let stopped = false;

  const stop = () => {
    stopped = true;
    clock.clearTimeout(timer);
    clock.clearTimeout(deadline);
  };
  const finish = (phase: SettlePhase) => {
    stop();
    onPhase(phase);
  };
  const tick = async () => {
    if (stopped) return;
    if (!isActive()) return stop();
    attempt += 1;
    // 조회 실패는 아직 반영되지 않은 것으로 보고 다음 차례에 다시 묻는다.
    const settled = await check().catch(() => false);
    if (stopped) return;
    if (!isActive()) return stop();
    if (settled) return finish("idle");
    if (attempt >= SETTLE_DELAYS_MS.length) return finish("gave-up");
    timer = clock.setTimeout(() => void tick(), SETTLE_DELAYS_MS[attempt]);
  };

  onPhase("waiting");
  timer = clock.setTimeout(() => void tick(), SETTLE_DELAYS_MS[0]);
  const deadline = clock.setTimeout(() => {
    if (stopped) return;
    if (!isActive()) return stop();
    finish("gave-up");
  }, SETTLE_TIME_LIMIT_MS);
  return stop;
}

/** 202 접수 뒤 반영을 기다린다. 시작한 세션이 끝나면 타이머와 결과를 버린다. */
export function useSettle() {
  const [phase, setPhase] = useState<SettlePhase>("idle");
  const stopRef = useRef<() => void>(() => {});
  const sessionRef = useRef<number | null>(null);

  const stop = useCallback(() => {
    stopRef.current();
    sessionRef.current = null;
    setPhase("idle");
  }, []);

  // onSettled는 마감 전에 반영이 확인됐을 때만 부른다. 마감 뒤 도착한 결과로는 부르지 않는다.
  const start = useCallback(
    (check: () => Promise<boolean>, onSettled?: () => void) => {
      stopRef.current();
      const session = currentIssuerSession();
      sessionRef.current = session;
      stopRef.current = startSettle({
        check,
        isActive: () => isIssuerSessionActive(session),
        onPhase: (next) => {
          setPhase(next);
          if (next === "idle") onSettled?.();
        },
      });
    },
    [],
  );

  useEffect(
    () =>
      subscribeToIssuerAccess(() => {
        const session = sessionRef.current;
        if (session !== null && !isIssuerSessionActive(session)) stop();
      }),
    [stop],
  );
  useEffect(() => () => stopRef.current(), []);

  return {
    phase,
    waiting: phase === "waiting",
    gaveUp: phase === "gave-up",
    start,
    stop,
  };
}
