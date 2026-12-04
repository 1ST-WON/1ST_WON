import { useEffect, useState, useTransition, type ReactNode } from "react";
import { CheckIcon, SettingsIcon, FileTextIcon } from "@/shared/ui/icons";
import { executeAllocationAction, finalizeAllocationAction } from "../actions";
import type { ActionResult, AllocStatus, ReviewCheck } from "../types";
import { VerdictText } from "./AllocStatusText";

type TabKey = "basic" | "summary" | "result" | "investors";
type Mode = "run" | "review" | "confirm";
type Rows = Array<[string, string]>;

export interface AllocView {
  productNo: string;
  title: string;
  status: AllocStatus;
  canRun: boolean;
  runReason: string;
  canConfirm: boolean;
  confirmReason: string;
  basic: Rows;
  verdict: { ok: boolean; label: string };
  summary: Rows;
  result: Rows | null;
  investors: Array<{
    investorId: string;
    investorName: string;
    requestedUnits: string;
    allocatedUnits: string;
    paymentWon: string;
    refundWon: string;
  }> | null;
  checks: ReviewCheck[] | null;
}

const panel = "rounded-xl border border-line bg-white px-5 py-4";
const buttonBase =
  "flex h-11 items-center gap-2 rounded-lg px-5 text-body font-bold transition disabled:cursor-not-allowed disabled:opacity-40";

const dialogCopy = {
  run: {
    title: "배정을 실행할까요?",
    body: "마감된 청약을 기준으로 정수 좌 균등배정을 계산합니다. 확정하기 전에는 다시 실행해 결과를 새로 계산할 수 있습니다. 모집 좌수에 못 미치면 모집 취소로 계산되고 증거금은 전액 환불 대상이 됩니다.",
    confirm: "배정 실행",
    success: "배정을 계산했습니다. 결과를 검토한 뒤 확정해 주세요.",
  },
  confirm: {
    title: "배정을 확정할까요?",
    body: "확정하면 배정 결과가 고정되고 납입·환불 단계로 넘어갑니다. 확정 후에는 다시 계산할 수 없습니다.",
    confirm: "배정 확정",
    success: "배정을 확정했습니다. 납입·환불 단계로 넘어갈 수 있습니다.",
  },
} as const;

function InfoRows({
  rows,
  labelWidth = 150,
}: {
  rows: Rows;
  labelWidth?: number;
}) {
  return (
    <dl>
      {rows.map(([label, value]) => (
        <div
          key={label}
          style={{ gridTemplateColumns: `${labelWidth}px 1fr` }}
          className="grid border-b border-line/70 text-small last:border-0"
        >
          <dt className="bg-[#f4f6fa] px-4 py-2.5 text-muted">{label}</dt>
          <dd className="px-4 py-2.5 font-medium">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function AllocDetailClient({ view }: { view: AllocView }) {
  const [tab, setTab] = useState<TabKey>("basic");
  const [mode, setMode] = useState<Mode | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!mode) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMode(null);
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [mode]);

  function open(next: Mode) {
    setError(null);
    setMessage(null);
    setMode(next);
  }

  function submit() {
    if (mode !== "run" && mode !== "confirm") return;
    setError(null);
    startTransition(async () => {
      const result: ActionResult =
        mode === "run"
          ? await executeAllocationAction(view.productNo)
          : await finalizeAllocationAction(view.productNo);
      if (result.ok) {
        setMessage(dialogCopy[mode].success);
        setMode(null);
        if (mode === "run") setTab("result");
      } else {
        setError(result.message);
      }
    });
  }

  const tabs: Array<{ key: TabKey; label: string }> = [
    { key: "basic", label: "기본정보" },
    { key: "summary", label: "청약 결과 요약" },
    { key: "result", label: "배정 결과" },
    { key: "investors", label: "투자자별 배정 결과" },
  ];

  const empty = (text: string) => (
    <p className={`${panel} py-12 text-center text-body text-muted`}>{text}</p>
  );

  const basicPanel = (
    <section aria-label="상품 기본정보" className={panel}>
      <h3 className="text-lead font-bold">상품 기본정보</h3>
      <div className="mt-3">
        <dl>
          {view.basic.map(([label, value]) => (
            <div
              key={label}
              className="grid grid-cols-[150px_1fr] border-b border-line/70 text-small"
            >
              <dt className="bg-[#f4f6fa] px-4 py-2.5 text-muted">{label}</dt>
              <dd className="px-4 py-2.5 font-medium">{value}</dd>
            </div>
          ))}
          <div className="grid grid-cols-[150px_1fr] text-small">
            <dt className="bg-[#f4f6fa] px-4 py-2.5 text-muted">공모상태</dt>
            <dd className="px-4 py-2.5">
              <VerdictText ok={view.verdict.ok} label={view.verdict.label} />
            </dd>
          </div>
        </dl>
      </div>
    </section>
  );

  const summaryPanel = (
    <section aria-label="청약 결과 요약" className={`${panel} max-w-[820px]`}>
      <h3 className="text-lead font-bold">청약 결과 요약</h3>
      <div className="mt-3">
        <InfoRows rows={view.summary} />
      </div>
    </section>
  );

  const resultPanel = view.result ? (
    <section aria-label="배정 결과" className={`${panel} max-w-[820px]`}>
      <h3 className="text-lead font-bold">배정 결과</h3>
      <div className="mt-3">
        <InfoRows rows={view.result} />
      </div>
    </section>
  ) : (
    empty(
      view.runReason ||
        "아직 배정을 실행하지 않았습니다. 아래 배정 실행을 눌러 주세요.",
    )
  );

  const investorsPanel = view.investors ? (
    <section aria-label="투자자별 배정 결과" className={panel}>
      <h3 className="flex items-baseline gap-3 text-lead font-bold">
        투자자별 배정 결과
        <span className="text-small font-normal text-muted">
          총 {view.investors.length.toLocaleString("ko-KR")}명
        </span>
      </h3>
      <div className="mt-3 max-h-[380px] overflow-y-auto">
        <table className="w-full text-small">
          <thead className="sticky top-0 bg-[#f1f4f9] text-muted">
            <tr>
              <th scope="col" className="px-4 py-2 text-left font-medium">
                투자자
              </th>
              <th scope="col" className="px-4 py-2 text-right font-medium">
                신청 좌수
              </th>
              <th scope="col" className="px-4 py-2 text-right font-medium">
                배정 좌수
              </th>
              <th scope="col" className="px-4 py-2 text-right font-medium">
                납입금액
              </th>
              <th scope="col" className="px-4 py-2 text-right font-medium">
                환불금액
              </th>
            </tr>
          </thead>
          <tbody>
            {view.investors.map((row) => (
              <tr
                key={row.investorId}
                className="border-b border-line/70 last:border-0"
              >
                <td className="px-4 py-2">
                  {row.investorName}{" "}
                  <span className="text-caption text-muted">
                    {row.investorId}
                  </span>
                </td>
                <td className="px-4 py-2 text-right tabular-nums">
                  {Number(row.requestedUnits).toLocaleString("ko-KR")}좌
                </td>
                <td className="px-4 py-2 text-right font-medium tabular-nums">
                  {Number(row.allocatedUnits).toLocaleString("ko-KR")}좌
                </td>
                <td className="px-4 py-2 text-right tabular-nums">
                  {Number(row.paymentWon).toLocaleString("ko-KR")}원
                </td>
                <td className="px-4 py-2 text-right tabular-nums">
                  {Number(row.refundWon).toLocaleString("ko-KR")}원
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-small text-muted">
        투자자 이름은 마스킹된 값만 표시합니다. 환불은 확정 후 납입·환불
        단계에서 처리합니다.
      </p>
    </section>
  ) : (
    empty("배정을 실행하면 투자자별 결과가 표시됩니다.")
  );

  const panels: Record<TabKey, ReactNode> = {
    basic: basicPanel,
    summary: summaryPanel,
    result: resultPanel,
    investors: investorsPanel,
  };

  return (
    <section
      aria-label={`${view.title} 배정 관리 상세`}
      className="rounded-2xl border border-line bg-white px-6 py-5 shadow-card"
    >
      <h2 className="flex items-baseline gap-3 text-title-lg font-bold">
        배정 관리 상세
        <span className="text-body font-normal tabular-nums text-foreground/80">
          ({view.productNo})
        </span>
      </h2>

      <div
        role="tablist"
        aria-label="배정 관리 상세 구분"
        className="mt-5 flex flex-wrap gap-1 border-b border-line"
      >
        {tabs.map((item) => {
          const selected = item.key === tab;
          return (
            <button
              key={item.key}
              id={`alloc-tab-${item.key}`}
              role="tab"
              type="button"
              aria-selected={selected}
              aria-controls="alloc-tabpanel"
              onClick={() => setTab(item.key)}
              className={`-mb-px border-b-[3px] px-5 py-3 text-body transition-colors ${
                selected
                  ? "border-accent font-bold text-accent"
                  : "border-transparent font-medium text-foreground/75 hover:text-accent"
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>
      <div
        id="alloc-tabpanel"
        role="tabpanel"
        aria-labelledby={`alloc-tab-${tab}`}
        className="mt-4"
      >
        {panels[tab]}
      </div>

      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <button
          type="button"
          disabled={!view.canRun}
          title={view.canRun ? undefined : view.runReason}
          onClick={() => open("run")}
          className={`${buttonBase} border border-line bg-white text-foreground/85 hover:border-accent hover:text-accent`}
        >
          <SettingsIcon className="h-4 w-4" />
          배정 실행
        </button>
        <button
          type="button"
          disabled={!view.checks}
          title={
            view.checks ? undefined : "배정을 실행한 뒤 검토할 수 있습니다."
          }
          onClick={() => open("review")}
          className={`${buttonBase} border border-line bg-white text-foreground/85 hover:border-accent hover:text-accent`}
        >
          <FileTextIcon className="h-4 w-4" />
          결과 검토
        </button>
        <button
          type="button"
          disabled={!view.canConfirm}
          title={view.canConfirm ? undefined : view.confirmReason}
          onClick={() => open("confirm")}
          className={`${buttonBase} bg-accent text-white shadow-[0_4px_12px_rgb(36_130_197/0.25)] hover:brightness-95`}
        >
          <CheckIcon className="h-4 w-4" />
          배정 확정
        </button>
      </div>

      {message && (
        <p
          role="status"
          className="fixed bottom-6 right-6 z-50 max-w-[420px] rounded-xl bg-navy px-5 py-3 text-small font-medium text-white shadow-lift"
        >
          {message}
          <button
            type="button"
            onClick={() => setMessage(null)}
            className="ml-3 text-white/70 underline"
          >
            닫기
          </button>
        </p>
      )}

      {mode && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4"
          onClick={() => setMode(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="alloc-dialog-title"
            onClick={(event) => event.stopPropagation()}
            className="w-full max-w-[520px] rounded-2xl bg-white px-6 py-6 shadow-lift"
          >
            <h2 id="alloc-dialog-title" className="text-title font-bold">
              {mode === "review" ? "배정 결과 검토" : dialogCopy[mode].title}
            </h2>
            <p className="mt-1 text-small text-muted">
              {view.productNo} · {view.title}
            </p>

            {mode === "review" && view.checks && (
              <ul className="mt-4">
                {view.checks.map((check) => (
                  <li
                    key={check.id}
                    className="border-b border-line/70 py-2.5 text-small last:border-0"
                  >
                    <p className="flex items-center gap-2">
                      <span
                        aria-hidden="true"
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white ${
                          check.ok ? "bg-emerald-500" : "bg-up"
                        }`}
                      >
                        {check.ok ? "✓" : "!"}
                      </span>
                      <span className="font-medium">{check.label}</span>
                    </p>
                    <p
                      className={`mt-1 pl-7 ${check.ok ? "text-foreground/80" : "font-medium text-up"}`}
                    >
                      {check.detail}
                    </p>
                  </li>
                ))}
              </ul>
            )}
            {(mode === "run" || mode === "confirm") && (
              <p className="mt-4 rounded-xl bg-brand-soft px-4 py-3 text-small">
                {dialogCopy[mode].body}
              </p>
            )}
            {error && (
              <p
                role="alert"
                className="mt-3 rounded-xl bg-[#fdecee] px-4 py-2.5 text-small font-medium text-up"
              >
                {error}
              </p>
            )}
            <div className="mt-5 flex gap-2">
              <button
                type="button"
                onClick={() => setMode(null)}
                className="h-11 flex-1 rounded-xl border border-line text-body font-bold text-foreground/80 hover:border-accent hover:text-accent"
              >
                {mode === "review" ? "닫기" : "취소"}
              </button>
              {mode !== "review" && (
                <button
                  type="button"
                  onClick={submit}
                  disabled={pending}
                  className="h-11 flex-1 rounded-xl bg-accent text-body font-bold text-white transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {pending ? "처리 중…" : dialogCopy[mode].confirm}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
