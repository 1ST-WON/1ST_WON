import type { ReactNode } from "react";

/**
 * 비동기 작업(202 접수 후 상태 조회)의 현재 상태 안내.
 * processing: 접수되어 처리 중, failed: failureCode와 함께 실패, hold: 자동 처리를 멈추고 확인을 기다림.
 */
export type AsyncNoticeState = "processing" | "failed" | "hold";

export interface AsyncNoticeData {
  state: AsyncNoticeState;
  title: string;
  /** 실패·보류 사유 코드(failureCode) */
  failureCode?: string;
  body: string;
  rows?: Array<[label: string, value: string]>;
}

const STYLE: Record<
  AsyncNoticeState,
  { box: string; dot: string; title: string }
> = {
  processing: {
    box: "border-[#b9d8ee] bg-brand-soft",
    dot: "bg-[#2482c5] animate-pulse",
    title: "text-foreground",
  },
  failed: {
    box: "border-[#f3c4ca] bg-[#fdecee]",
    dot: "bg-up",
    title: "text-up",
  },
  hold: {
    box: "border-[#f0d9a0] bg-[#fff8e6]",
    dot: "bg-[#e0a526]",
    title: "text-[#8a5a00]",
  },
};

export function AsyncNotice({
  notice,
  children,
}: {
  notice: AsyncNoticeData;
  children?: ReactNode;
}) {
  const style = STYLE[notice.state];
  return (
    <section
      role={notice.state === "failed" ? "alert" : "status"}
      aria-label="처리 상태 안내"
      className={`rounded-xl border px-5 py-4 ${style.box}`}
    >
      <h3
        className={`flex flex-wrap items-center gap-2 text-body font-bold ${style.title}`}
      >
        <span
          aria-hidden="true"
          className={`h-2.5 w-2.5 rounded-full ${style.dot}`}
        />
        {notice.title}
        {notice.failureCode && (
          <span className="rounded bg-white/70 px-1.5 py-0.5 text-caption font-bold tabular-nums">
            {notice.failureCode}
          </span>
        )}
      </h3>
      <p className="mt-1.5 text-small text-foreground/85">{notice.body}</p>
      {notice.rows && notice.rows.length > 0 && (
        <dl className="mt-2.5 flex flex-wrap gap-x-6 gap-y-1 text-caption text-muted">
          {notice.rows.map(([label, value]) => (
            <div key={label} className="flex gap-1.5">
              <dt>{label}</dt>
              <dd className="font-medium tabular-nums text-foreground/80">
                {value}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {children}
    </section>
  );
}
