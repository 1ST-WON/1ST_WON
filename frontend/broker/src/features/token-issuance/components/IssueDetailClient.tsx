import { useEffect, useState, useTransition, type ReactNode } from "react";
import type { HistoryEntry } from "@/features/applications/types";
import { formatKstDateTime } from "@/shared/lib/datetime";
import { AsyncNotice, type AsyncNoticeData } from "@/shared/ui/AsyncNotice";
import { CheckIcon } from "@/shared/ui/icons";
import { OwnerApprovalPanel } from "@/features/owner-approval/components/OwnerApprovalPanel";
import type { OwnerApprovalView } from "@/features/owner-approval/types";
import {
  confirmIssuanceAction,
  finalizeIssuanceAction,
  lockIssuanceManifestAction,
  registerOwnerApprovalAction,
  simulateIssuanceFailureAction,
} from "../actions";
import type {
  ActionResult,
  IssueStatus,
  LedgerEntry,
  NextStep,
} from "../types";
import { IssueStatusText } from "./IssueStatusText";

type TabKey = "info" | "approval" | "ledger" | "log" | "recon";
/** 대화상자로 확인받는 단계. Owner 승인은 전용 탭에서 거래 해시를 입력하므로 제외한다. */
type Mode = Exclude<NextStep, "approval">;
type Tone = "ok" | "wait" | "fail";

export interface IssueView {
  productNo: string;
  title: string;
  status: IssueStatus;
  /** 비동기 처리(접수·실패·보류) 안내 */
  notice?: AsyncNoticeData;
  /** 개발 환경에서만 true: 처리 중인 발행을 실패로 만들어 보는 시연 버튼 */
  demoFail?: boolean;
  next: NextStep | null;
  approval: OwnerApprovalView;
  basic: Array<[string, string]>;
  /** copy가 있으면 복사 버튼을 붙인다. 화면에는 줄인 값을, 복사에는 전체 값을 쓴다. */
  chain: Array<{ label: string; value: string; copy?: string }>;
  quantity: Array<{ label: string; value: string; tone?: Tone }>;
  steps: Array<{
    label: string;
    value: string;
    tone: "done" | "doing" | "todo";
  }>;
  ledger: { rows: LedgerEntry[]; holders: number; total: string };
  recon: Array<{ label: string; value: string; tone?: Tone }>;
  log: HistoryEntry[];
}

const panel = "rounded-xl border border-line bg-white px-5 py-4";
const buttonBase =
  "flex h-10 items-center gap-2 rounded-lg px-4 text-small font-medium transition disabled:cursor-not-allowed disabled:opacity-40";

const NEXT_LABEL: Record<NextStep, string> = {
  manifest: "발행 명세 확정",
  approval: "Owner 승인 등록",
  finalize: "발행 증빙 확인",
  confirm: "발행 확정",
};

const dialogCopy: Record<
  Mode,
  { title: string; body: string; confirm: string; success: string }
> = {
  manifest: {
    title: "발행 명세를 확정할까요?",
    body: "종목·컨트랙트 등록과 수신 투자자의 신원 등록이 끝나 있어야 합니다. 최종 발행 수량과 수신 계좌의 적격성을 확인한 뒤, 주소별 수량 명세와 해시를 확정합니다. 이후 Owner가 이 해시를 직접 승인해야 발행할 수 있습니다.",
    confirm: "명세 확정",
    success:
      "발행 명세를 확정했습니다. Owner 승인 탭에서 승인 거래를 등록해 주세요.",
  },
  finalize: {
    title: "발행 증빙을 확인할까요?",
    body: "블록이 finalized 되었음을 확인하고 온체인 발행 수량과 고객계좌부를 대사합니다. 수량이 어긋나면 발행 완료로 넘어가지 않습니다.",
    confirm: "증빙 확인",
    success:
      "발행 증빙을 확인하고 대사를 마쳤습니다. 발행 확정을 할 수 있습니다.",
  },
  confirm: {
    title: "발행을 확정할까요?",
    body: "대사가 일치한 발행만 확정할 수 있고, 확정 후에는 되돌릴 수 없습니다.",
    confirm: "발행 확정",
    success: "발행을 확정했습니다.",
  },
};

const toneText: Record<Tone, string> = {
  ok: "text-emerald-700",
  wait: "text-muted",
  fail: "text-up",
};
const toneMark: Record<Tone, string> = { ok: "✓", wait: "…", fail: "!" };
const toneBg: Record<Tone, string> = {
  ok: "bg-emerald-500",
  wait: "bg-[#b8c2d3]",
  fail: "bg-up",
};

function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // 클립보드를 쓸 수 없는 환경에서는 조용히 넘어간다.
    }
  }
  return (
    <button
      type="button"
      onClick={copy}
      aria-label={`${label} 복사`}
      className="ml-1.5 inline-flex h-6 items-center rounded border border-line px-1.5 text-caption text-muted transition hover:border-accent hover:text-accent"
    >
      {copied ? "복사됨" : "복사"}
    </button>
  );
}

function Rows({
  rows,
  labelWidth = 120,
}: {
  rows: Array<{ label: string; value: string; copy?: string; tone?: Tone }>;
  labelWidth?: number;
}) {
  return (
    <dl>
      {rows.map((row) => (
        <div
          key={row.label}
          style={{ gridTemplateColumns: `${labelWidth}px 1fr` }}
          className="grid border-b border-line/70 text-small last:border-0"
        >
          <dt className="bg-[#f4f6fa] px-3 py-2.5 text-muted">{row.label}</dt>
          <dd className="flex items-center gap-1.5 px-3 py-2.5 font-medium">
            {row.tone && (
              <span
                aria-hidden="true"
                className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white ${toneBg[row.tone]}`}
              >
                {toneMark[row.tone]}
              </span>
            )}
            <span className={row.tone ? toneText[row.tone] : undefined}>
              {row.value}
            </span>
            {row.copy && <CopyButton value={row.copy} label={row.label} />}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function IssueDetailClient({ view }: { view: IssueView }) {
  const [tab, setTab] = useState<TabKey>("info");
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

  function open(next: NextStep) {
    setError(null);
    setMessage(null);
    // Owner 승인은 대화상자 대신 승인 탭에서 진행한다.
    if (next === "approval") setTab("approval");
    else setMode(next);
  }

  function submit() {
    if (!mode) return;
    setError(null);
    startTransition(async () => {
      let result: ActionResult;
      if (mode === "manifest")
        result = await lockIssuanceManifestAction(view.productNo);
      else if (mode === "finalize")
        result = await finalizeIssuanceAction(view.productNo);
      else result = await confirmIssuanceAction(view.productNo);
      if (result.ok) {
        setMessage(dialogCopy[mode].success);
        setMode(null);
      } else {
        setError(result.message);
      }
    });
  }

  const tabs: Array<{ key: TabKey; label: string }> = [
    { key: "info", label: "발행 정보" },
    { key: "approval", label: "Owner 승인" },
    { key: "ledger", label: "고객계좌부" },
    { key: "log", label: "발행 로그" },
    { key: "recon", label: "대사 결과" },
  ];

  const stepMark = (tone: "done" | "doing" | "todo"): ReactNode => (
    <span
      aria-hidden="true"
      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
        tone === "done"
          ? "bg-emerald-500 text-white"
          : tone === "doing"
            ? "border-2 border-accent bg-white text-accent"
            : "border-2 border-line bg-white text-transparent"
      }`}
    >
      {tone === "done" ? "✓" : tone === "doing" ? "•" : ""}
    </span>
  );

  const infoPanel = (
    <div className="grid items-start gap-4 xl:grid-cols-4">
      <section aria-label="기본 정보" className={panel}>
        <h3 className="text-lead font-bold">기본 정보</h3>
        <div className="mt-3">
          <Rows
            rows={view.basic.map(([label, value]) => ({ label, value }))}
            labelWidth={100}
          />
        </div>
      </section>
      <section aria-label="온체인 발행 정보" className={panel}>
        <h3 className="text-lead font-bold">온체인 발행 정보</h3>
        <div className="mt-3">
          <Rows rows={view.chain} labelWidth={110} />
        </div>
        <p className="mt-2 text-caption text-muted">
          컨트랙트 주소, 해시, 블록번호는 시연용 값이며 실제 Sepolia 트랜잭션이
          아닙니다.
        </p>
      </section>
      <section aria-label="발행 수량 및 대사 현황" className={panel}>
        <h3 className="text-lead font-bold">발행 수량 및 대사 현황</h3>
        <div className="mt-3">
          <Rows rows={view.quantity} labelWidth={110} />
        </div>
      </section>
      <section aria-label="발행 절차 현황" className={panel}>
        <h3 className="text-lead font-bold">발행 절차 현황</h3>
        <ul className="mt-3">
          {view.steps.map((step) => (
            <li
              key={step.label}
              className="flex items-center gap-2.5 border-b border-line/70 py-2.5 text-small last:border-0"
            >
              {stepMark(step.tone)}
              <span className="min-w-0 flex-1 font-medium">{step.label}</span>
              <span
                className={`shrink-0 text-right ${step.tone === "done" ? "text-foreground/80" : "text-muted"}`}
              >
                {step.value}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );

  const ledgerPanel = (
    <section aria-label="고객계좌부" className={`${panel} max-w-[820px]`}>
      <h3 className="flex items-baseline gap-3 text-lead font-bold">
        고객계좌부
        <span className="text-small font-normal text-muted">
          권리자 {view.ledger.holders.toLocaleString("ko-KR")}명 · 합계{" "}
          {view.ledger.total}
        </span>
      </h3>
      <div className="mt-3 max-h-[360px] overflow-y-auto">
        <table className="w-full text-small">
          <thead className="sticky top-0 bg-[#f1f4f9] text-muted">
            <tr>
              <th scope="col" className="px-4 py-2 text-left font-medium">
                계좌번호
              </th>
              <th scope="col" className="px-4 py-2 text-left font-medium">
                투자자
              </th>
              <th scope="col" className="px-4 py-2 text-right font-medium">
                최초 기재 좌수
              </th>
            </tr>
          </thead>
          <tbody>
            {view.ledger.rows.map((row) => (
              <tr
                key={row.accountNo}
                className="border-b border-line/70 last:border-0"
              >
                <td className="px-4 py-2 tabular-nums">{row.accountNo}</td>
                <td className="px-4 py-2">{row.investorName}</td>
                <td className="px-4 py-2 text-right tabular-nums">
                  {Number(row.units).toLocaleString("ko-KR")}좌
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-small text-muted">
        시연 데이터입니다. 투자자 이름은 마스킹되어 표시됩니다.
      </p>
    </section>
  );

  const logPanel =
    view.log.length === 0 ? (
      <p className={`${panel} py-12 text-center text-body text-muted`}>
        발행 로그가 없습니다.
      </p>
    ) : (
      <ol
        className={`${panel} relative flex max-w-[820px] flex-col gap-4 before:absolute before:bottom-6 before:left-[25px] before:top-6 before:w-px before:bg-line`}
      >
        {[...view.log].reverse().map((entry, index) => (
          <li key={`${entry.at}-${index}`} className="relative flex gap-3 pl-6">
            <span
              aria-hidden="true"
              className="absolute left-0 top-1.5 h-[11px] w-[11px] rounded-full bg-accent ring-4 ring-white"
            />
            <div className="min-w-0">
              <p className="text-body">
                <span className="font-bold">{entry.action}</span>
                <span className="text-muted"> · {entry.actor}</span>
              </p>
              {entry.note && (
                <p className="mt-0.5 text-small text-foreground/80">
                  {entry.note}
                </p>
              )}
              <time className="mt-0.5 block text-caption tabular-nums text-muted">
                {formatKstDateTime(entry.at)}
              </time>
            </div>
          </li>
        ))}
      </ol>
    );

  const reconPanel = (
    <section aria-label="대사 결과" className={`${panel} max-w-[720px]`}>
      <h3 className="text-lead font-bold">대사 결과</h3>
      <div className="mt-3">
        <Rows rows={view.recon} labelWidth={170} />
      </div>
      <p className="mt-3 text-small text-muted">
        예정 발행 좌수, 온체인 발행 수량, 고객계좌부 합계가 모두 같아야 일치로
        표시되며, 일치해야 발행을 확정할 수 있습니다.
      </p>
    </section>
  );

  const approvalPanel = (
    <OwnerApprovalPanel
      view={view.approval}
      onSubmit={(txHash) => registerOwnerApprovalAction(view.productNo, txHash)}
      onDone={(text) => {
        setMessage(text);
        setTab("info");
      }}
    />
  );

  const panels: Record<TabKey, ReactNode> = {
    info: infoPanel,
    approval: approvalPanel,
    ledger: ledgerPanel,
    log: logPanel,
    recon: reconPanel,
  };

  return (
    <section
      aria-label={`${view.title} 발행 상세`}
      className="rounded-2xl border border-line bg-white px-6 py-5 shadow-card"
    >
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-baseline gap-3">
          <h2 className="text-title-lg font-bold">발행 상세</h2>
          <span className="text-small tabular-nums text-muted">
            ({view.productNo})
          </span>
          <IssueStatusText status={view.status} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={view.next === null}
            title={
              view.next === null ? "이미 발행이 확정되었습니다." : undefined
            }
            onClick={() => view.next && open(view.next)}
            className={`${buttonBase} bg-accent text-white shadow-[0_4px_12px_rgb(36_130_197/0.25)] hover:brightness-95`}
          >
            <CheckIcon className="h-4 w-4" />
            {view.next ? NEXT_LABEL[view.next] : "발행 확정"}
          </button>
        </div>
      </header>

      {view.notice && (
        <div className="mt-4">
          <AsyncNotice notice={view.notice}>
            {view.demoFail && (
              <button
                type="button"
                disabled={pending}
                onClick={() =>
                  startTransition(async () => {
                    const result = await simulateIssuanceFailureAction(
                      view.productNo,
                    );
                    if (!result.ok) setMessage(result.message);
                  })
                }
                className="mt-3 h-8 rounded-lg border border-dashed border-brand/50 px-3 text-caption font-bold text-brand hover:bg-white/60 disabled:opacity-40"
              >
                시연용: 체인 처리 실패로 만들기
              </button>
            )}
          </AsyncNotice>
        </div>
      )}

      <div
        role="tablist"
        aria-label="발행 상세 구분"
        className="mt-5 flex flex-wrap gap-1 border-b border-line"
      >
        {tabs.map((item) => {
          const selected = item.key === tab;
          return (
            <button
              key={item.key}
              id={`issue-tab-${item.key}`}
              role="tab"
              type="button"
              aria-selected={selected}
              aria-controls="issue-tabpanel"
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
        id="issue-tabpanel"
        role="tabpanel"
        aria-labelledby={`issue-tab-${tab}`}
        className="mt-4"
      >
        {panels[tab]}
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
            aria-labelledby="issue-dialog-title"
            onClick={(event) => event.stopPropagation()}
            className="w-full max-w-[480px] rounded-2xl bg-white px-6 py-6 shadow-lift"
          >
            <h2 id="issue-dialog-title" className="text-title font-bold">
              {dialogCopy[mode].title}
            </h2>
            <p className="mt-1 text-small text-muted">
              {view.productNo} · {view.title}
            </p>
            <p className="mt-4 rounded-xl bg-brand-soft px-4 py-3 text-small">
              {dialogCopy[mode].body}
            </p>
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
                취소
              </button>
              <button
                type="button"
                onClick={submit}
                disabled={pending}
                className="h-11 flex-1 rounded-xl bg-accent text-body font-bold text-white transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {pending ? "처리 중…" : dialogCopy[mode].confirm}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
