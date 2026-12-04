import { useEffect, useState, useTransition, type ReactNode } from "react";
import type { HistoryEntry } from "@/features/applications/types";
import { formatKstDateTime } from "@/shared/lib/datetime";
import { CheckIcon, FileTextIcon } from "@/shared/ui/icons";
import { completeProcessingAction } from "../actions";
import type { ActionResult, PrStatus } from "../types";
import { PrStatusText } from "./PrStatusText";

type TabKey = "basic" | "payment" | "refund" | "spec" | "history";
type Rows = Array<[string, string]>;

export interface PrView {
  productNo: string;
  title: string;
  status: PrStatus;
  canProcess: boolean;
  processReason: string;
  left: Rows;
  right: Rows;
  payments: Array<{
    investorId: string;
    investorName: string;
    allocatedUnits: string;
    paymentWon: string;
  }>;
  paymentSummary: Rows;
  refunds: Array<{
    investorId: string;
    investorName: string;
    refundWon: string;
    statusLabel: string;
    refundedAt?: string;
  }>;
  refundSummary: Rows;
  /** 발행 명세. 배정 확정 후 환불까지 끝나야 생성된다. */
  spec: Rows | null;
  history: HistoryEntry[];
}

const panel = "rounded-xl border border-line bg-white px-5 py-4";
const buttonBase =
  "flex h-11 items-center gap-2 rounded-lg px-5 text-body font-bold transition disabled:cursor-not-allowed disabled:opacity-40";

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

function downloadCsv(filename: string, header: string[], lines: string[][]) {
  const blob = new Blob(
    [
      `﻿${[header.join(","), ...lines.map((line) => line.join(","))].join("\n")}`,
    ],
    {
      type: "text/csv;charset=utf-8",
    },
  );
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function PrDetailClient({ view }: { view: PrView }) {
  const [tab, setTab] = useState<TabKey>("basic");
  const [dialog, setDialog] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!dialog) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setDialog(false);
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [dialog]);

  function submit() {
    setError(null);
    startTransition(async () => {
      const result: ActionResult = await completeProcessingAction(
        view.productNo,
      );
      if (result.ok) {
        setMessage("환불 대기 건을 모두 환불 처리했습니다.");
        setDialog(false);
      } else {
        setError(result.message);
      }
    });
  }

  const tabs: Array<{ key: TabKey; label: string }> = [
    { key: "basic", label: "기본정보" },
    { key: "payment", label: "납입 현황" },
    { key: "refund", label: "환불 현황" },
    { key: "spec", label: "발행 명세" },
    { key: "history", label: "처리 이력" },
  ];

  const basicPanel = (
    <section aria-label="상품 기본정보" className={panel}>
      <h3 className="text-lead font-bold">상품 기본정보</h3>
      <div className="mt-3 grid gap-x-8 xl:grid-cols-2">
        <InfoRows rows={view.left} />
        <div>
          <InfoRows rows={view.right} />
          <div className="grid grid-cols-[150px_1fr] text-small">
            <dt className="bg-[#f4f6fa] px-4 py-2.5 text-muted">처리상태</dt>
            <dd className="px-4 py-2.5">
              <PrStatusText status={view.status} />
            </dd>
          </div>
        </div>
      </div>
    </section>
  );

  const paymentPanel = (
    <section aria-label="납입 현황" className={panel}>
      <h3 className="text-lead font-bold">납입 현황</h3>
      <div className="mt-3 max-w-[720px]">
        <InfoRows rows={view.paymentSummary} />
      </div>
      <div className="mt-4 max-h-[320px] overflow-y-auto">
        <table className="w-full text-small">
          <thead className="sticky top-0 bg-[#f1f4f9] text-muted">
            <tr>
              <th scope="col" className="px-4 py-2 text-left font-medium">
                투자자
              </th>
              <th scope="col" className="px-4 py-2 text-right font-medium">
                배정 좌수
              </th>
              <th scope="col" className="px-4 py-2 text-right font-medium">
                납입금액
              </th>
              <th scope="col" className="px-4 py-2 text-center font-medium">
                납입 상태
              </th>
            </tr>
          </thead>
          <tbody>
            {view.payments.map((row) => (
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
                  {Number(row.allocatedUnits).toLocaleString("ko-KR")}좌
                </td>
                <td className="px-4 py-2 text-right tabular-nums">
                  {Number(row.paymentWon).toLocaleString("ko-KR")}원
                </td>
                <td className="px-4 py-2 text-center">납입 완료</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-small text-muted">
        납입은 청약증거금에서 배정금액을 차감해 처리하며, 같은 자금은 한 번만
        차감합니다.
      </p>
    </section>
  );

  const refundPanel = (
    <section aria-label="환불 현황" className={panel}>
      <h3 className="text-lead font-bold">환불 현황</h3>
      <div className="mt-3 max-w-[720px]">
        <InfoRows rows={view.refundSummary} />
      </div>
      {view.refunds.length === 0 ? (
        <p className="py-8 text-center text-small text-muted">
          환불 대상이 없습니다.
        </p>
      ) : (
        <div className="mt-4 max-h-[320px] overflow-y-auto">
          <table className="w-full text-small">
            <thead className="sticky top-0 bg-[#f1f4f9] text-muted">
              <tr>
                <th scope="col" className="px-4 py-2 text-left font-medium">
                  투자자
                </th>
                <th scope="col" className="px-4 py-2 text-right font-medium">
                  환불금액
                </th>
                <th scope="col" className="px-4 py-2 text-center font-medium">
                  상태
                </th>
                <th scope="col" className="px-4 py-2 text-center font-medium">
                  환불 일시
                </th>
              </tr>
            </thead>
            <tbody>
              {view.refunds.map((row) => (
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
                    {Number(row.refundWon).toLocaleString("ko-KR")}원
                  </td>
                  <td className="px-4 py-2 text-center font-medium">
                    {row.statusLabel}
                  </td>
                  <td className="px-4 py-2 text-center tabular-nums">
                    {row.refundedAt ? formatKstDateTime(row.refundedAt) : "-"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );

  const historyPanel =
    view.history.length === 0 ? (
      <p className={`${panel} py-12 text-center text-body text-muted`}>
        처리 이력이 없습니다.
      </p>
    ) : (
      <ol
        className={`${panel} relative flex max-w-[720px] flex-col gap-4 before:absolute before:bottom-6 before:left-[25px] before:top-6 before:w-px before:bg-line`}
      >
        {[...view.history].reverse().map((entry, index) => (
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

  const specPanel = (
    <section aria-label="발행 명세" className={`${panel} max-w-[720px]`}>
      <h3 className="text-lead font-bold">발행 명세</h3>
      {view.spec ? (
        <div className="mt-3">
          <InfoRows rows={view.spec} />
        </div>
      ) : (
        <p className="py-12 text-center text-small text-muted">
          환불까지 처리되면 발행 명세가 생성됩니다.
        </p>
      )}
    </section>
  );

  const panels: Record<TabKey, ReactNode> = {
    basic: basicPanel,
    spec: specPanel,
    payment: paymentPanel,
    refund: refundPanel,
    history: historyPanel,
  };

  return (
    <section
      aria-label={`${view.title} 납입·환불 상세`}
      className="rounded-2xl border border-line bg-white px-6 py-5 shadow-card"
    >
      <h2 className="flex items-baseline gap-3 text-title-lg font-bold">
        납입·환불 상세
        <span className="text-body font-normal tabular-nums text-foreground/80">
          ({view.productNo})
        </span>
      </h2>

      <div
        role="tablist"
        aria-label="납입·환불 상세 구분"
        className="mt-5 flex flex-wrap gap-1 border-b border-line"
      >
        {tabs.map((item) => {
          const selected = item.key === tab;
          return (
            <button
              key={item.key}
              id={`pr-tab-${item.key}`}
              role="tab"
              type="button"
              aria-selected={selected}
              aria-controls="pr-tabpanel"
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
        id="pr-tabpanel"
        role="tabpanel"
        aria-labelledby={`pr-tab-${tab}`}
        className="mt-4"
      >
        {panels[tab]}
      </div>

      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <button
          type="button"
          onClick={() =>
            downloadCsv(
              `납입내역_${view.productNo}.csv`,
              ["투자자ID", "투자자", "배정 좌수", "납입금액(원)"],
              view.payments.map((row) => [
                row.investorId,
                row.investorName,
                row.allocatedUnits,
                row.paymentWon,
              ]),
            )
          }
          className={`${buttonBase} border border-line bg-white text-foreground/85 hover:border-accent hover:text-accent`}
        >
          <FileTextIcon className="h-4 w-4" />
          납입 내역 다운로드
        </button>
        <button
          type="button"
          onClick={() =>
            downloadCsv(
              `환불내역_${view.productNo}.csv`,
              ["투자자ID", "투자자", "환불금액(원)", "상태", "환불 일시"],
              view.refunds.map((row) => [
                row.investorId,
                row.investorName,
                row.refundWon,
                row.statusLabel,
                row.refundedAt ? formatKstDateTime(row.refundedAt) : "",
              ]),
            )
          }
          disabled={view.refunds.length === 0}
          title={
            view.refunds.length === 0 ? "환불 대상이 없습니다." : undefined
          }
          className={`${buttonBase} border border-line bg-white text-foreground/85 hover:border-accent hover:text-accent`}
        >
          <FileTextIcon className="h-4 w-4" />
          환불 내역 다운로드
        </button>
        <button
          type="button"
          disabled={!view.canProcess}
          title={view.canProcess ? undefined : view.processReason}
          onClick={() => {
            setError(null);
            setMessage(null);
            setDialog(true);
          }}
          className={`${buttonBase} bg-accent text-white shadow-[0_4px_12px_rgb(36_130_197/0.25)] hover:brightness-95`}
        >
          <CheckIcon className="h-4 w-4" />
          처리 완료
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

      {dialog && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4"
          onClick={() => setDialog(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="pr-dialog-title"
            onClick={(event) => event.stopPropagation()}
            className="w-full max-w-[460px] rounded-2xl bg-white px-6 py-6 shadow-lift"
          >
            <h2 id="pr-dialog-title" className="text-title font-bold">
              납입·환불을 처리 완료할까요?
            </h2>
            <p className="mt-1 text-small text-muted">
              {view.productNo} · {view.title}
            </p>
            <p className="mt-4 rounded-xl bg-brand-soft px-4 py-3 text-small">
              환불 대기 중인 투자자의 증거금 환불을 한꺼번에 처리합니다. 이미
              환불한 건은 다시 처리하지 않으며, 처리 후에는 되돌릴 수 없습니다.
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
                onClick={() => setDialog(false)}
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
                {pending ? "처리 중…" : "처리 완료"}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
