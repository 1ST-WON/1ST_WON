import { useEffect, useState, useTransition, type ReactNode } from "react";
import type { HistoryEntry } from "@/features/applications/types";
import { formatKstDateTime } from "@/shared/lib/datetime";
import { CheckIcon, DownloadIcon } from "@/shared/ui/icons";
import { closeSubscriptionAction } from "../actions";
import type { ActionResult, SubscriptionStage } from "../types";
import { StageText } from "./StageText";

type TabKey = "basic" | "status" | "investors" | "closing" | "history";
type Rows = Array<[string, string]>;

export interface StatusView {
  productNo: string;
  title: string;
  stage: SubscriptionStage;
  stepLabel: string;
  canClose: boolean;
  closeReason: string;
  basic: Rows;
  conditionRows: Rows;
  percent: number;
  summaryRows: Rows;
  scheduleRows: Rows;
  investors: Array<{
    investorId: string;
    investorName: string;
    units: string;
    depositWon: string;
    firstAt: string;
  }>;
  subscriptions: Array<{
    id: string;
    investorName: string;
    units: string;
    depositWon: string;
    subscribedAt: string;
  }>;
  closingRows: Rows;
  verdict: { ok: boolean; text: string };
  history: HistoryEntry[];
}

const panel = "rounded-xl border border-line bg-white px-5 py-4";
const buttonBase =
  "flex h-10 items-center gap-2 rounded-lg px-4 text-small font-medium transition disabled:cursor-not-allowed disabled:opacity-40";

function InfoRows({
  rows,
  labelWidth = 110,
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
          <dt className="bg-[#f4f6fa] px-3 py-2.5 text-muted">{label}</dt>
          <dd className="px-3 py-2.5 font-medium">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** 청약 내역을 CSV로 내려받는다. 투자자 이름은 마스킹된 값만 들어 있다. */
function downloadCsv(view: StatusView) {
  const header = [
    "청약번호",
    "투자자",
    "청약 좌수",
    "청약금액(원)",
    "접수 일시",
  ];
  const lines = view.subscriptions.map((item) =>
    [
      item.id,
      item.investorName,
      item.units,
      item.depositWon,
      formatKstDateTime(item.subscribedAt),
    ].join(","),
  );
  const blob = new Blob([`﻿${[header.join(","), ...lines].join("\n")}`], {
    type: "text/csv;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `청약내역_${view.productNo}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

export function StatusDetailClient({ view }: { view: StatusView }) {
  const [tab, setTab] = useState<TabKey>("status");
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
      const result: ActionResult = await closeSubscriptionAction(
        view.productNo,
      );
      if (result.ok) {
        setMessage("청약 마감 처리했습니다. 배정 단계로 넘어갈 수 있습니다.");
        setDialog(false);
      } else {
        setError(result.message);
      }
    });
  }

  const tabs: Array<{ key: TabKey; label: string }> = [
    { key: "basic", label: "기본 정보" },
    { key: "status", label: "청약 현황" },
    { key: "investors", label: "청약자 현황" },
    { key: "closing", label: "마감 처리" },
    { key: "history", label: "처리 이력" },
  ];

  const productPanel = (
    <section aria-label="상품 기본정보" className={panel}>
      <h3 className="text-lead font-bold">상품 기본정보</h3>
      <div className="mt-3">
        <InfoRows rows={view.basic} />
      </div>
    </section>
  );

  const statusPanel = (
    <>
      <div className="grid items-start gap-4 xl:grid-cols-3">
        {productPanel}
        <section aria-label="청약 현황 요약" className={panel}>
          <h3 className="text-lead font-bold">청약 현황 요약</h3>
          <div className="mt-3 flex items-center gap-3">
            <div
              role="progressbar"
              aria-valuenow={Math.round(view.percent)}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="모집 좌수 대비 청약 달성률"
              className="h-2.5 flex-1 overflow-hidden rounded-full bg-[#e3e9f2]"
            >
              <div
                className="h-full rounded-full bg-accent"
                style={{ width: `${Math.min(100, view.percent)}%` }}
              />
            </div>
            <span className="w-12 text-right text-small font-medium tabular-nums">
              {Math.round(view.percent)}%
            </span>
          </div>
          <div className="mt-3">
            <InfoRows rows={view.summaryRows} />
          </div>
          <div className="grid grid-cols-[110px_1fr] border-t border-line/70 text-small">
            <dt className="bg-[#f4f6fa] px-3 py-2.5 text-muted">현재 상태</dt>
            <dd className="px-3 py-2.5">
              <StageText stage={view.stage} />
            </dd>
          </div>
        </section>
        <section aria-label="마감 관리 및 일정" className={panel}>
          <h3 className="text-lead font-bold">마감 관리 / 일정</h3>
          <div className="mt-3">
            <dl>
              {view.scheduleRows.map(([label, value]) => (
                <div
                  key={label}
                  className="grid grid-cols-[110px_1fr] border-b border-line/70 text-small"
                >
                  <dt className="bg-[#f4f6fa] px-3 py-2.5 text-muted">
                    {label}
                  </dt>
                  <dd className="px-3 py-2.5 font-medium">{value}</dd>
                </div>
              ))}
              <div className="grid grid-cols-[110px_1fr] border-b border-line/70 text-small">
                <dt className="bg-[#f4f6fa] px-3 py-2.5 text-muted">
                  현재 처리 단계
                </dt>
                <dd className="px-3 py-2.5">
                  <StageText stage={view.stage} label={view.stepLabel} />
                </dd>
              </div>
              <div className="grid grid-cols-[110px_1fr] text-small">
                <dt className="bg-[#f4f6fa] px-3 py-2.5 text-muted">
                  안내 메모
                </dt>
                <dd className="px-3 py-2.5 font-medium">
                  청약 기간 종료 후 마감 처리 시 배정 단계로 연결
                </dd>
              </div>
            </dl>
          </div>
        </section>
      </div>
      <p className="mt-4 flex items-center gap-2 rounded-xl bg-[#e6f1f8] px-4 py-3 text-small text-accent">
        <span aria-hidden="true">ⓘ</span>
        공개 완료된 상품만 청약 현황 및 마감 관리 대상으로 표시됩니다.
      </p>
    </>
  );

  const basicPanel = (
    <div className="grid items-start gap-4 xl:grid-cols-2">
      {productPanel}
      <section aria-label="공모 조건" className={panel}>
        <h3 className="text-lead font-bold">공모 조건</h3>
        <div className="mt-3">
          <InfoRows rows={view.conditionRows} labelWidth={130} />
        </div>
      </section>
    </div>
  );

  const investorsPanel = (
    <section aria-label="청약자 현황" className={`${panel} max-w-[820px]`}>
      <h3 className="flex items-baseline gap-3 text-lead font-bold">
        청약자 현황
        <span className="text-small font-normal text-muted">
          총 {view.investors.length.toLocaleString("ko-KR")}명
        </span>
      </h3>
      {view.investors.length === 0 ? (
        <p className="py-10 text-center text-small text-muted">
          아직 청약한 투자자가 없습니다.
        </p>
      ) : (
        <div className="mt-3 max-h-[360px] overflow-y-auto">
          <table className="w-full text-small">
            <thead className="sticky top-0 bg-[#f1f4f9] text-muted">
              <tr>
                <th scope="col" className="px-4 py-2 text-left font-medium">
                  투자자
                </th>
                <th scope="col" className="px-4 py-2 text-right font-medium">
                  청약 좌수
                </th>
                <th scope="col" className="px-4 py-2 text-right font-medium">
                  청약금액
                </th>
                <th scope="col" className="px-4 py-2 text-center font-medium">
                  최초 접수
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
                    {Number(row.units).toLocaleString("ko-KR")}좌
                  </td>
                  <td className="px-4 py-2 text-right tabular-nums">
                    {Number(row.depositWon).toLocaleString("ko-KR")}원
                  </td>
                  <td className="px-4 py-2 text-center tabular-nums">
                    {formatKstDateTime(row.firstAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-3 text-small text-muted">
        투자자 이름은 마스킹된 값만 표시합니다.
      </p>
    </section>
  );

  const closingPanel = (
    <section aria-label="마감 처리" className={`${panel} max-w-[720px]`}>
      <h3 className="text-lead font-bold">마감 처리</h3>
      <div className="mt-3">
        <InfoRows rows={view.closingRows} labelWidth={150} />
      </div>
      <p
        className={`mt-3 rounded-lg px-3 py-2.5 text-small font-medium ${
          view.verdict.ok
            ? "bg-emerald-50 text-emerald-800"
            : "bg-[#fdecee] text-up"
        }`}
      >
        {view.verdict.text}
      </p>
      <p className="mt-2 text-small text-muted">
        모집 판정과 배정은 마감 처리 뒤 배정 단계에서 확정합니다. 마감 일시가
        지나야 마감 처리할 수 있습니다.
      </p>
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

  const panels: Record<TabKey, ReactNode> = {
    basic: basicPanel,
    status: statusPanel,
    investors: investorsPanel,
    closing: closingPanel,
    history: historyPanel,
  };

  return (
    <section
      aria-label={`${view.title} 청약 상세`}
      className="rounded-2xl border border-line bg-white px-6 py-5 shadow-card"
    >
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-baseline gap-3">
          <h2 className="text-title-lg font-bold">청약 상세</h2>
          <span className="text-small tabular-nums text-muted">
            ({view.productNo})
          </span>
          <StageText stage={view.stage} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => downloadCsv(view)}
            disabled={view.subscriptions.length === 0}
            title={
              view.subscriptions.length === 0
                ? "내려받을 청약 내역이 없습니다."
                : undefined
            }
            className={`${buttonBase} border border-line bg-white text-foreground/85 hover:border-accent hover:text-accent`}
          >
            <DownloadIcon className="h-4 w-4" />
            청약 내역 다운로드
          </button>
          <button
            type="button"
            disabled={!view.canClose}
            title={view.canClose ? undefined : view.closeReason}
            onClick={() => {
              setError(null);
              setDialog(true);
            }}
            className={`${buttonBase} bg-accent text-white shadow-[0_4px_12px_rgb(36_130_197/0.25)] hover:brightness-95`}
          >
            <CheckIcon className="h-4 w-4" />
            청약 마감 처리
          </button>
        </div>
      </header>

      <div
        role="tablist"
        aria-label="청약 상세 구분"
        className="mt-5 flex flex-wrap gap-1 border-b border-line"
      >
        {tabs.map((item) => {
          const selected = item.key === tab;
          return (
            <button
              key={item.key}
              id={`status-tab-${item.key}`}
              role="tab"
              type="button"
              aria-selected={selected}
              aria-controls="status-tabpanel"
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
        id="status-tabpanel"
        role="tabpanel"
        aria-labelledby={`status-tab-${tab}`}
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

      {dialog && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4"
          onClick={() => setDialog(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="status-dialog-title"
            onClick={(event) => event.stopPropagation()}
            className="w-full max-w-[460px] rounded-2xl bg-white px-6 py-6 shadow-lift"
          >
            <h2 id="status-dialog-title" className="text-title font-bold">
              청약을 마감 처리할까요?
            </h2>
            <p className="mt-1 text-small text-muted">
              {view.productNo} · {view.title}
            </p>
            <p className="mt-4 rounded-xl bg-brand-soft px-4 py-3 text-small">
              마감 처리하면 현재까지의 청약 집계가 고정되고 배정 단계로
              넘어갑니다. 마감 후에는 청약을 더 받을 수 없고 되돌릴 수 없습니다.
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
                {pending ? "처리 중…" : "청약 마감 처리"}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
