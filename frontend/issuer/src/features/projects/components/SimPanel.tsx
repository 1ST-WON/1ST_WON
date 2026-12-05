import { useState } from "react";
import { useRefreshAll } from "../api";
import {
  simAdvance,
  simResolveReview,
  simStatus,
} from "@/shared/api/mock-issuer";

// 증권사가 하는 일을 대신 눌러 보는 시연 전용 패널. 실서버에는 없다.
export function SimPanel() {
  const [open, setOpen] = useState(true);
  const [, setTick] = useState(0);
  const refresh = useRefreshAll();
  const step = simStatus();
  if (!step) return null;

  const run = (action: () => unknown) => {
    action();
    setTick((n) => n + 1);
    void refresh();
  };
  const isReview = step.index === 1;

  return (
    <aside className="pg-sim" aria-label="증권사 처리 시뮬레이터">
      <button
        className="pg-sim-head"
        type="button"
        onClick={() => setOpen(!open)}
      >
        <b>증권사 처리 시뮬레이터</b>
        <span>{open ? "접기" : "펼치기"}</span>
      </button>
      {open && (
        <div className="pg-sim-body">
          <div>
            {step.index} / {step.total} · {step.label}
          </div>
          <div className="pg-sim-bar">
            <i style={{ width: `${(step.index / step.total) * 100}%` }} />
          </div>
          {step.hint && <p className="pg-muted">{step.hint}</p>}
          {isReview ? (
            <>
              <button
                className="pg-btn primary"
                type="button"
                onClick={() => run(() => simResolveReview("APPROVED"))}
              >
                심사 승인
              </button>
              <button
                className="pg-btn"
                type="button"
                onClick={() =>
                  run(() => simResolveReview("SUPPLEMENT_REQUIRED"))
                }
              >
                보완 요청
              </button>
              <button
                className="pg-btn"
                type="button"
                onClick={() => run(() => simResolveReview("REJECTED"))}
              >
                반려
              </button>
            </>
          ) : (
            <button
              className="pg-btn primary"
              type="button"
              disabled={!step.ready}
              onClick={() => run(simAdvance)}
            >
              다음 단계 진행
            </button>
          )}
        </div>
      )}
    </aside>
  );
}
