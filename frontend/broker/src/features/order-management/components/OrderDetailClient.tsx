import { useState, type ReactNode } from "react";
import type { HistoryEntry } from "@/features/applications/types";
import { formatKstDateTime } from "@/shared/lib/datetime";
import { DownloadIcon } from "@/shared/ui/icons";
import type { Fill, OrderStatus } from "../types";
import { OrderStatusText } from "./OrderStatusText";

type TabKey = "basic" | "fills" | "changes" | "investor";
type Rows = Array<[string, string]>;

/** 주문 상세. MTS와 거래소가 보낸 결과를 보여 주는 조회 화면이다. */
export interface OrderView {
  orderId: string;
  title: string;
  status: OrderStatus;
  basic: Rows;
  summary: Rows;
  steps: Array<{ label: string; state: "done" | "current" | "todo" }>;
  timeline: Array<HistoryEntry & { future?: boolean }>;
  fills: Fill[];
  changes: HistoryEntry[];
  investor: Rows;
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

export function OrderDetailClient({ view }: { view: OrderView }) {
  const [tab, setTab] = useState<TabKey>("basic");

  function downloadFills() {
    const header = ["체결ID", "체결 수량", "체결 가격(원)", "체결 일시"];
    const lines = view.fills.map((fill) =>
      [fill.id, fill.units, fill.priceWon, formatKstDateTime(fill.at)].join(
        ",",
      ),
    );
    const blob = new Blob([`﻿${[header.join(","), ...lines].join("\n")}`], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `체결내역_${view.orderId}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  const tabs: Array<{ key: TabKey; label: string }> = [
    { key: "basic", label: "기본 정보" },
    { key: "fills", label: "체결 내역" },
    { key: "changes", label: "정정·취소 이력" },
    { key: "investor", label: "투자자 정보" },
  ];

  const basicPanel = (
    <div className="grid items-start gap-4 xl:grid-cols-3">
      <section aria-label="주문 기본정보" className={panel}>
        <h3 className="text-lead font-bold">주문 기본정보</h3>
        <div className="mt-3">
          <InfoRows rows={view.basic} />
        </div>
      </section>

      <section aria-label="체결 요약" className={panel}>
        <h3 className="text-lead font-bold">체결 요약</h3>
        <div className="mt-3">
          <div className="grid grid-cols-[110px_1fr] border-b border-line/70 text-small">
            <dt className="bg-[#f4f6fa] px-3 py-2.5 text-muted">체결상태</dt>
            <dd className="px-3 py-2.5">
              <OrderStatusText status={view.status} />
            </dd>
          </div>
          <InfoRows rows={view.summary} />
        </div>
        <ol className="mt-4 grid grid-cols-3 rounded-xl bg-[#f4f6fa] px-3 py-4">
          {view.steps.map((step, index) => (
            <li
              key={step.label}
              className="relative flex flex-col items-center text-center"
            >
              {index > 0 && (
                <span
                  aria-hidden="true"
                  className={`absolute right-1/2 top-[11px] h-0.5 w-full ${step.state === "todo" ? "bg-line" : "bg-accent"}`}
                />
              )}
              <span
                className={`relative z-10 flex h-6 w-6 items-center justify-center rounded-full border-2 text-[11px] font-bold ${
                  step.state === "done"
                    ? "border-accent bg-accent text-white"
                    : step.state === "current"
                      ? "border-accent bg-white text-accent"
                      : "border-line bg-white text-transparent"
                }`}
              >
                {step.state === "done" ? "✓" : ""}
              </span>
              <span
                className={`mt-1.5 text-caption ${step.state === "todo" ? "text-muted" : "font-bold"}`}
              >
                {step.label}
              </span>
            </li>
          ))}
        </ol>
      </section>

      <section aria-label="처리 이력" className={panel}>
        <h3 className="text-lead font-bold">처리 이력</h3>
        <ol className="relative mt-4 flex flex-col gap-3 before:absolute before:bottom-3 before:left-[11px] before:top-3 before:w-px before:bg-line">
          {view.timeline.map((entry, index) => (
            <li
              key={`${entry.at}-${index}`}
              className="relative flex items-start gap-3 text-small"
            >
              <span
                aria-hidden="true"
                className={`relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 text-[11px] font-bold ${
                  entry.future
                    ? "border-line bg-white text-transparent"
                    : "border-emerald-500 bg-emerald-500 text-white"
                }`}
              >
                {entry.future ? "" : "✓"}
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-bold">{entry.action}</p>
                {entry.note && (
                  <p className="text-foreground/80">{entry.note}</p>
                )}
                <time className="text-caption tabular-nums text-muted">
                  {entry.future
                    ? `${entry.at} 예정`
                    : formatKstDateTime(entry.at)}
                </time>
              </div>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );

  const fillsPanel = (
    <section aria-label="체결 내역" className={`${panel} max-w-[820px]`}>
      <h3 className="text-lead font-bold">
        체결 내역{" "}
        <span className="text-small font-normal text-muted">
          총 {view.fills.length}건
        </span>
      </h3>
      {view.fills.length === 0 ? (
        <p className="py-10 text-center text-small text-muted">
          아직 체결된 내역이 없습니다.
        </p>
      ) : (
        <table className="mt-3 w-full text-small">
          <thead className="bg-[#f1f4f9] text-muted">
            <tr>
              <th scope="col" className="px-4 py-2 text-left font-medium">
                체결ID
              </th>
              <th scope="col" className="px-4 py-2 text-right font-medium">
                체결 수량
              </th>
              <th scope="col" className="px-4 py-2 text-right font-medium">
                체결 가격
              </th>
              <th scope="col" className="px-4 py-2 text-center font-medium">
                체결 일시
              </th>
            </tr>
          </thead>
          <tbody>
            {view.fills.map((fill) => (
              <tr
                key={fill.id}
                className="border-b border-line/70 last:border-0"
              >
                <td className="px-4 py-2 tabular-nums">{fill.id}</td>
                <td className="px-4 py-2 text-right tabular-nums">
                  {Number(fill.units).toLocaleString("ko-KR")}좌
                </td>
                <td className="px-4 py-2 text-right tabular-nums">
                  {Number(fill.priceWon).toLocaleString("ko-KR")}원
                </td>
                <td className="px-4 py-2 text-center tabular-nums">
                  {formatKstDateTime(fill.at)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="mt-3 text-small text-muted">
        체결은 거래소가 보낸 결과이며, 같은 체결 ID는 한 번만 반영됩니다.
      </p>
    </section>
  );

  const changesPanel = (
    <section aria-label="정정·취소 이력" className={`${panel} max-w-[720px]`}>
      <h3 className="text-lead font-bold">정정·취소 이력</h3>
      {view.changes.length === 0 ? (
        <p className="py-10 text-center text-small text-muted">
          투자자의 정정·취소 요청이 없습니다.
        </p>
      ) : (
        <ol className="relative mt-4 flex flex-col gap-4 before:absolute before:bottom-3 before:left-[5px] before:top-3 before:w-px before:bg-line">
          {[...view.changes].reverse().map((entry, index) => (
            <li
              key={`${entry.at}-${index}`}
              className="relative flex gap-3 pl-6"
            >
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
      )}
      <p className="mt-3 text-small text-muted">
        정정·취소는 투자자가 MTS에서 요청하며, 이 화면은 그 결과를 저장해 보여
        줍니다.
      </p>
    </section>
  );

  const investorPanel = (
    <section aria-label="투자자 정보" className={`${panel} max-w-[720px]`}>
      <h3 className="text-lead font-bold">투자자 정보</h3>
      <div className="mt-3">
        <InfoRows rows={view.investor} labelWidth={150} />
      </div>
      <p className="mt-3 text-small text-muted">
        투자자 이름은 마스킹된 값만 표시합니다.
      </p>
    </section>
  );

  const panels: Record<TabKey, ReactNode> = {
    basic: basicPanel,
    fills: fillsPanel,
    changes: changesPanel,
    investor: investorPanel,
  };

  return (
    <section
      aria-label={`${view.title} 주문 상세`}
      className="rounded-2xl border border-line bg-white px-6 py-5 shadow-card"
    >
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-baseline gap-3">
          <h2 className="text-title-lg font-bold">주문 상세</h2>
          <span className="text-small tabular-nums text-muted">
            ({view.orderId})
          </span>
          <OrderStatusText status={view.status} />
        </div>
        <button
          type="button"
          disabled={view.fills.length === 0}
          title={
            view.fills.length === 0
              ? "내려받을 체결 내역이 없습니다."
              : undefined
          }
          onClick={downloadFills}
          className={`${buttonBase} border border-line bg-white text-foreground/85 hover:border-accent hover:text-accent`}
        >
          <DownloadIcon className="h-4 w-4" />
          체결 내역 다운로드
        </button>
      </header>

      <div
        role="tablist"
        aria-label="주문 상세 구분"
        className="mt-5 flex flex-wrap gap-1 border-b border-line"
      >
        {tabs.map((item) => {
          const selected = item.key === tab;
          return (
            <button
              key={item.key}
              id={`order-tab-${item.key}`}
              role="tab"
              type="button"
              aria-selected={selected}
              aria-controls="order-tabpanel"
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
        id="order-tabpanel"
        role="tabpanel"
        aria-labelledby={`order-tab-${tab}`}
        className="mt-4"
      >
        {panels[tab]}
      </div>
    </section>
  );
}
