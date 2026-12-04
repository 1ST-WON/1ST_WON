import { useEffect, useState, useTransition, type ReactNode } from "react";
import type { HistoryEntry } from "@/features/applications/types";
import { formatKstDateTime } from "@/shared/lib/datetime";
import { formatUnits, formatWon } from "@/shared/lib/money";
import { AutoRefresh } from "@/shared/ui/AutoRefresh";
import {
  activateTradingAction,
  restrictTradingAction,
  resumeTradingAction,
} from "../actions";
import {
  MARKET_REFRESH_MS,
  REFERENCE_LABELS,
  type MarketInfo,
} from "../market";
import {
  REASON_MAX,
  TRANSFER_RESTRICTION_WRITE_ENABLED,
  type ActionResult,
  type ListingStatus,
} from "../types";
import { ListingStatusText } from "./ListingStatusText";

type TabKey = "basic" | "trading" | "market" | "info" | "history";
type Mode = "activate" | "restrict" | "resume";
type Rows = Array<[string, string]>;

export interface ListingView {
  code: string;
  name: string;
  status: ListingStatus;
  /** 변경 버전. 처리 요청에 expectedVersion으로 보낸다. */
  version: number;
  /** 개발 환경에서만 채워지는 시연용 거래지원 승인 참조 */
  demoSupportReference?: string;
  left: Rows;
  right: Rows;
  tradingRows: Rows;
  tradeAction: { activate: boolean; restrict: boolean; resume: boolean };
  infoRows: Rows;
  history: HistoryEntry[];
  market: MarketInfo;
}

const panel = "rounded-xl border border-line bg-white px-5 py-4";
const smallButton =
  "h-10 rounded-lg border border-line bg-white px-4 text-small font-bold text-foreground/85 transition hover:border-accent hover:text-accent disabled:cursor-not-allowed disabled:opacity-40";

const titles: Record<Mode, string> = {
  activate: "거래를 개시할까요?",
  restrict: "거래를 제한할까요?",
  resume: "거래 제한을 해제할까요?",
};

const confirmLabels: Record<Mode, string> = {
  activate: "거래 개시",
  restrict: "거래 제한",
  resume: "제한 해제",
};

/** 주소별 동결·해제(API SEC-045). 실제 컨트랙트 ABI를 확인하기 전에는 쓰기를 비활성으로 둔다. */
function TransferRestrictionNotice() {
  return (
    <section
      aria-label="주소별 동결·해제"
      className="mt-6 border-t border-line pt-4"
    >
      <h4 className="text-body font-bold">주소별 동결·해제</h4>
      <p className="mt-1 text-small text-muted">
        특정 계좌의 이전을 막거나 푸는 기능입니다. 실제 컨트랙트 ABI를 확인하기
        전에는 사용할 수 없습니다.
      </p>
      <fieldset
        disabled={!TRANSFER_RESTRICTION_WRITE_ENABLED}
        className="mt-3 grid gap-2 opacity-60 sm:grid-cols-[1fr_140px_120px]"
      >
        <input
          aria-label="계좌번호"
          placeholder="계좌번호"
          className="h-10 rounded-lg border border-line bg-[#f4f7fb] px-3 text-small"
        />
        <select
          aria-label="처리 유형"
          className="h-10 rounded-lg border border-line bg-[#f4f7fb] px-3 text-small"
        >
          <option>동결</option>
          <option>해제</option>
        </select>
        <input
          aria-label="수량(선택)"
          placeholder="수량(선택)"
          className="h-10 rounded-lg border border-line bg-[#f4f7fb] px-3 text-small"
        />
        <input
          aria-label="사유"
          placeholder="사유"
          className="h-10 rounded-lg border border-line bg-[#f4f7fb] px-3 text-small sm:col-span-3"
        />
      </fieldset>
      <button
        type="button"
        disabled={!TRANSFER_RESTRICTION_WRITE_ENABLED}
        className={`${smallButton} mt-3`}
      >
        동결·해제 요청
      </button>
    </section>
  );
}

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

export function ListingDetailClient({ view }: { view: ListingView }) {
  const [tab, setTab] = useState<TabKey>("basic");
  const [mode, setMode] = useState<Mode | null>(null);
  const [reason, setReason] = useState("");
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
    setReason("");
    setError(null);
    setMessage(null);
    setMode(next);
  }

  function submit() {
    if (!mode) return;
    setError(null);
    startTransition(async () => {
      let result: ActionResult;
      let success: string;
      if (mode === "activate") {
        result = await activateTradingAction(view.code, reason, view.version);
        success = "거래를 개시했습니다. 이제 주문이 접수됩니다.";
      } else if (mode === "restrict") {
        result = await restrictTradingAction(view.code, reason, view.version);
        success = "거래를 제한했습니다. 신규 주문이 접수되지 않습니다.";
      } else {
        result = await resumeTradingAction(view.code, reason, view.version);
        success = "거래 제한을 해제했습니다.";
      }
      if (result.ok) {
        setMessage(success);
        setMode(null);
      } else {
        setError(result.message);
      }
    });
  }

  const tabs: Array<{ key: TabKey; label: string }> = [
    { key: "basic", label: "기본정보" },
    { key: "trading", label: "거래정보" },
    { key: "market", label: "시장정보" },
    { key: "info", label: "종목정보" },
    { key: "history", label: "관리이력" },
  ];

  const basicPanel = (
    <section aria-label="종목 기본정보" className={panel}>
      <h3 className="text-lead font-bold">종목 기본정보</h3>
      <div className="mt-3 grid gap-x-8 xl:grid-cols-2">
        <InfoRows rows={view.left} />
        <div>
          <div className="grid grid-cols-[150px_1fr] border-b border-line/70 text-small">
            <dt className="bg-[#f4f6fa] px-4 py-2.5 text-muted">거래상태</dt>
            <dd className="px-4 py-2.5">
              <ListingStatusText status={view.status} />
            </dd>
          </div>
          <InfoRows rows={view.right} />
        </div>
      </div>
    </section>
  );

  const tradingPanel = (
    <section aria-label="거래정보" className={`${panel} max-w-[820px]`}>
      <h3 className="text-lead font-bold">거래정보</h3>
      <div className="mt-3">
        <InfoRows rows={view.tradingRows} />
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={!view.tradeAction.activate}
          onClick={() => open("activate")}
          className={smallButton}
        >
          거래 개시
        </button>
        <button
          type="button"
          disabled={!view.tradeAction.restrict}
          onClick={() => open("restrict")}
          className={smallButton}
        >
          거래 제한
        </button>
        <button
          type="button"
          disabled={!view.tradeAction.resume}
          onClick={() => open("resume")}
          className={smallButton}
        >
          제한 해제
        </button>
      </div>
      <TransferRestrictionNotice />
    </section>
  );

  const market = view.market;
  const available = market.availability === "AVAILABLE";
  const change = market.changeAmountWon
    ? BigInt(market.changeAmountWon)
    : BigInt(0);
  const changeTone =
    change > BigInt(0)
      ? "text-up"
      : change < BigInt(0)
        ? "text-down"
        : "text-foreground";
  const sign = change > BigInt(0) ? "▲" : change < BigInt(0) ? "▼" : "";
  const won = (value?: string) =>
    value === undefined ? "-" : formatWon(value);
  const marketPanel = (
    <section aria-label="시장정보" className={`${panel} max-w-[820px]`}>
      <h3 className="text-lead font-bold">시장정보</h3>
      <div className="mt-3 flex flex-wrap items-end gap-x-6 gap-y-1">
        <p className="text-[28px] font-bold leading-none tabular-nums">
          {won(market.currentPriceWon)}
        </p>
        {available && market.changeAmountWon !== undefined && (
          <p className={`text-body font-bold tabular-nums ${changeTone}`}>
            {sign}{" "}
            {formatWon((change < BigInt(0) ? -change : change).toString())}
            {market.changePercent !== undefined &&
              ` (${market.changePercent}%)`}
          </p>
        )}
        {!available && (
          <p className="text-body font-medium text-muted">시세 없음</p>
        )}
      </div>
      <div className="mt-4">
        <InfoRows
          rows={[
            ["시세 상태", available ? "제공 중" : "시세 없음"],
            [
              `기준가 (${REFERENCE_LABELS[market.referenceType]})`,
              formatWon(market.referencePriceWon),
            ],
            ["시가", won(market.openPriceWon)],
            ["고가", won(market.highPriceWon)],
            ["저가", won(market.lowPriceWon)],
            [
              "거래량",
              market.volume === undefined ? "-" : formatUnits(market.volume),
            ],
            ["거래대금", won(market.tradingValueWon)],
            ["집계 기준일", market.periodDate ?? "-"],
            ["기준 시각", market.asOf ? formatKstDateTime(market.asOf) : "-"],
          ]}
        />
      </div>
    </section>
  );

  const infoPanel = (
    <section aria-label="종목정보" className={`${panel} max-w-[820px]`}>
      <h3 className="text-lead font-bold">종목정보</h3>
      <div className="mt-3">
        <InfoRows rows={view.infoRows} />
      </div>
    </section>
  );

  const historyPanel =
    view.history.length === 0 ? (
      <p className={`${panel} py-12 text-center text-body text-muted`}>
        관리이력이 없습니다.
      </p>
    ) : (
      <ol
        className={`${panel} relative flex max-w-[820px] flex-col gap-4 before:absolute before:bottom-6 before:left-[25px] before:top-6 before:w-px before:bg-line`}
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
    trading: tradingPanel,
    market: marketPanel,
    info: infoPanel,
    history: historyPanel,
  };

  return (
    <section
      aria-label={`${view.name} 종목 상세`}
      className="rounded-2xl border border-line bg-white px-6 py-5 shadow-card"
    >
      <h2 className="flex items-baseline gap-3 text-title-lg font-bold">
        종목 상세
        <span className="text-body font-normal tabular-nums text-foreground/80">
          ({view.code})
        </span>
      </h2>

      <div
        role="tablist"
        aria-label="종목 상세 구분"
        className="mt-5 flex flex-wrap gap-1 border-b border-line"
      >
        {tabs.map((item) => {
          const selected = item.key === tab;
          return (
            <button
              key={item.key}
              id={`listing-tab-${item.key}`}
              role="tab"
              type="button"
              aria-selected={selected}
              aria-controls="listing-tabpanel"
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
      {tab === "market" && <AutoRefresh intervalMs={MARKET_REFRESH_MS} />}
      <div
        id="listing-tabpanel"
        role="tabpanel"
        aria-labelledby={`listing-tab-${tab}`}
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
            aria-labelledby="listing-dialog-title"
            onClick={(event) => event.stopPropagation()}
            className="max-h-[92vh] w-full max-w-[500px] overflow-y-auto rounded-2xl bg-white px-6 py-6 shadow-lift"
          >
            <h2 id="listing-dialog-title" className="text-title font-bold">
              {titles[mode]}
            </h2>
            <p className="mt-1 text-small text-muted">
              {view.code} · {view.name}
            </p>

            <label className="mt-4 flex flex-col gap-1.5 text-small font-bold">
              {mode === "restrict" ? "제한 사유 (필수)" : "해제 사유 (필수)"}
              <textarea
                value={reason}
                maxLength={REASON_MAX}
                onChange={(event) => setReason(event.target.value)}
                rows={mode === "activate" ? 1 : 3}
                className="resize-none rounded-xl border border-line bg-[#f4f7fb] px-4 py-3 text-body font-normal outline-none transition focus:border-accent focus:bg-white"
              />
            </label>
            {mode === "activate" && (
              <div className="mt-2 flex items-center gap-2 text-caption text-muted">
                <span>
                  Broker 서버에 등록된 종목별 모의 승인 참조와 맞아야
                  개시됩니다.
                </span>
                {view.demoSupportReference && (
                  <button
                    type="button"
                    onClick={() => setReason(view.demoSupportReference ?? "")}
                    className="shrink-0 rounded border border-dashed border-brand/50 px-2 py-1 font-bold text-brand hover:bg-brand-soft"
                  >
                    시연용 값 채우기
                  </button>
                )}
              </div>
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
                취소
              </button>
              <button
                type="button"
                onClick={submit}
                disabled={pending || reason.trim() === ""}
                className={`h-11 flex-1 rounded-xl text-body font-bold text-white transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-40 ${
                  mode === "restrict" ? "bg-up" : "bg-accent"
                }`}
              >
                {pending ? "처리 중…" : confirmLabels[mode]}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
