import { useEffect, useState, useTransition, type ReactNode } from "react";
import type { HistoryEntry } from "@/features/applications/types";
import type { PublicationPhase } from "@/features/offerings/types";
import { formatKstDateTime } from "@/shared/lib/datetime";
import { CheckIcon, EditIcon, MonitorIcon } from "@/shared/ui/icons";
import {
  cancelPublicationAction,
  completeReviewAction,
  publishAction,
  savePublicInfoAction,
} from "../actions";
import {
  FINDINGS_MAX,
  RISK_NOTICE_MAX,
  SUMMARY_MAX,
  type ActionResult,
  type Requirement,
} from "../types";
import { PublishPill, SubscriptionPill } from "./PhasePill";

type TabKey =
  "basic" | "prospectus" | "risk" | "public" | "schedule" | "history";
type Mode = "edit" | "preview" | "publish" | "review" | "cancel";
type Rows = Array<[string, string]>;

export interface PublishView {
  productNo: string;
  title: string;
  phase: PublicationPhase;
  basic: Rows;
  requirements: Requirement[];
  allMet: boolean;
  summaryRows: Rows;
  prospectus: {
    summary: string;
    riskNotice: string;
    minimumConditions: string[];
    docName: string;
    registeredBy: string;
    registeredAt: string;
  } | null;
  rightRows: Rows;
  publicRows: Rows;
  privateItems: string[];
  review: { by: string; at: string; findings: string } | null;
  schedule: {
    openAt: string;
    closeAt: string;
    scheduledBy: string;
    scheduledAt: string;
  } | null;
  plannedPeriod: string;
  defaults: {
    summary: string;
    riskNotice: string;
    openLocal: string;
    closeLocal: string;
  };
  history: HistoryEntry[];
}

const panel = "rounded-xl border border-line bg-white px-5 py-4";
const textareaClass =
  "w-full resize-none rounded-xl border border-line bg-[#f4f7fb] px-4 py-3 text-body outline-none transition focus:border-accent focus:bg-white";
const buttonBase =
  "flex h-10 items-center gap-2 rounded-lg px-4 text-small font-medium transition disabled:cursor-not-allowed disabled:opacity-40";

function InfoRows({
  rows,
  labelWidth = 120,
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
          <dd className="whitespace-pre-line px-3 py-2.5 font-medium">
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return (
    <p className={`${panel} py-12 text-center text-body text-muted`}>
      {children}
    </p>
  );
}

export function PublishDetailClient({
  view,
  preview,
}: {
  view: PublishView;
  preview: ReactNode;
}) {
  const [tab, setTab] = useState<TabKey>("basic");
  const [mode, setMode] = useState<Mode | null>(null);
  const [summary, setSummary] = useState(view.defaults.summary);
  const [riskNotice, setRiskNotice] = useState(view.defaults.riskNotice);
  const [openAt, setOpenAt] = useState(view.defaults.openLocal);
  const [closeAt, setCloseAt] = useState(view.defaults.closeLocal);
  const [findings, setFindings] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const notPublished = view.phase === "NOT_SCHEDULED";

  useEffect(() => {
    if (!mode) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMode(null);
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [mode]);

  function open(next: Mode) {
    setSummary(view.defaults.summary);
    setRiskNotice(view.defaults.riskNotice);
    setOpenAt(view.defaults.openLocal);
    setCloseAt(view.defaults.closeLocal);
    setFindings("");
    setError(null);
    setMessage(null);
    setMode(next);
  }

  function submit() {
    if (!mode || mode === "preview") return;
    setError(null);
    startTransition(async () => {
      let result: ActionResult;
      let success: string;
      if (mode === "edit") {
        result = await savePublicInfoAction(
          view.productNo,
          summary,
          riskNotice,
        );
        success = "공개 정보를 저장했습니다.";
      } else if (mode === "review") {
        result = await completeReviewAction(view.productNo, findings);
        success = "투자자 공개 정보 검토를 완료했습니다.";
      } else if (mode === "publish") {
        result = await publishAction(view.productNo, openAt, closeAt);
        success = "상품을 공개했습니다. 청약 개시 일시에 청약이 시작됩니다.";
      } else {
        result = await cancelPublicationAction(view.productNo);
        success = "공개 예약을 취소했습니다.";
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
    { key: "basic", label: "기본 정보" },
    { key: "prospectus", label: "투자설명서" },
    { key: "risk", label: "투자위험·권리" },
    { key: "public", label: "공개 정보" },
    { key: "schedule", label: "청약 일정" },
    { key: "history", label: "처리 이력" },
  ];

  const publishDisabled = !notPublished || !view.allMet;
  const publishReason = !notPublished
    ? "이미 공개된 상품입니다."
    : "모든 공개 요건을 충족해야 공개할 수 있습니다.";

  const basicPanel = (
    <div className="grid items-start gap-4 xl:grid-cols-[1fr_1fr_1fr]">
      <section aria-label="상품 기본정보" className={panel}>
        <h3 className="text-lead font-bold">상품 기본정보</h3>
        <div className="mt-3">
          <InfoRows rows={view.basic} labelWidth={110} />
        </div>
      </section>

      <section aria-label="공개 요건 확인" className={panel}>
        <h3 className="text-lead font-bold">공개 요건 확인</h3>
        <ul className="mt-3">
          {view.requirements.map((item) => (
            <li
              key={item.id}
              className="flex items-center gap-3 border-b border-line/70 py-2.5 text-small last:border-0"
            >
              <span
                aria-hidden="true"
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                  item.done
                    ? "bg-emerald-500 text-white"
                    : "border-2 border-line bg-white"
                }`}
              >
                {item.done ? "✓" : ""}
              </span>
              <span className="min-w-0 flex-1 font-medium">
                {item.label}
                {!item.done && (
                  <span className="block text-caption font-normal text-muted">
                    {item.detail}
                  </span>
                )}
              </span>
              <span
                className={`shrink-0 rounded-full px-3 py-0.5 text-caption font-bold ${
                  item.done
                    ? "bg-emerald-50 text-emerald-700"
                    : "bg-[#eef1f5] text-foreground/70"
                }`}
              >
                {item.done ? "완료" : "대기"}
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-3 flex items-start gap-2 rounded-lg bg-[#e6f1f8] px-3 py-2.5 text-small text-accent">
          <span aria-hidden="true">ⓘ</span>
          {view.allMet
            ? "모든 공개 요건을 충족했습니다. 상품을 공개할 수 있습니다."
            : "모든 공개 요건 충족 시 상품 공개가 가능합니다."}
        </p>
        {notPublished &&
          view.requirements.find((item) => item.id === "review") &&
          !view.requirements.find((item) => item.id === "review")?.done && (
            <button
              type="button"
              onClick={() => open("review")}
              className="mt-3 h-10 w-full rounded-lg border border-accent text-small font-bold text-accent transition hover:bg-brand-soft"
            >
              투자자 공개 정보 검토 완료 처리
            </button>
          )}
      </section>

      <section aria-label="공개 정보 요약" className={panel}>
        <h3 className="text-lead font-bold">공개 정보 요약</h3>
        <div className="mt-3">
          <InfoRows rows={view.summaryRows} labelWidth={110} />
        </div>
      </section>
    </div>
  );

  const prospectusPanel = view.prospectus ? (
    <section aria-label="투자설명서" className={`${panel} max-w-[820px]`}>
      <h3 className="text-lead font-bold">투자설명서</h3>
      <div className="mt-3">
        <InfoRows
          labelWidth={130}
          rows={[
            ["첨부 파일", view.prospectus.docName],
            ["등록자", view.prospectus.registeredBy],
            ["등록일시", view.prospectus.registeredAt],
            ["요약", view.prospectus.summary],
          ]}
        />
      </div>
    </section>
  ) : (
    <Empty>
      등록된 투자설명서가 없습니다. 상단의 공개 정보 편집에서 등록해 주세요.
    </Empty>
  );

  const riskPanel = (
    <div className="grid max-w-[820px] gap-4">
      {view.prospectus ? (
        <section aria-label="투자위험 고지" className={panel}>
          <h3 className="text-lead font-bold">투자위험 고지</h3>
          <p className="mt-3 whitespace-pre-line rounded-lg bg-[#f4f6fa] px-4 py-3 text-small">
            {view.prospectus.riskNotice}
          </p>
          <h4 className="mt-4 text-body font-bold">최소 성립 조건 고지</h4>
          <ul className="mt-2 list-disc space-y-1.5 pl-5 text-small text-foreground/85">
            {view.prospectus.minimumConditions.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </section>
      ) : (
        <Empty>등록된 투자위험 정보가 없습니다.</Empty>
      )}
      <section aria-label="투자자 권리" className={panel}>
        <h3 className="text-lead font-bold">투자자 권리</h3>
        <div className="mt-3">
          <InfoRows rows={view.rightRows} labelWidth={130} />
        </div>
      </section>
    </div>
  );

  const publicPanel = (
    <div className="grid items-start gap-4 xl:grid-cols-[1.4fr_1fr]">
      <section aria-label="공개 항목" className={panel}>
        <h3 className="text-lead font-bold">MTS에 공개되는 정보</h3>
        <div className="mt-3">
          <InfoRows rows={view.publicRows} labelWidth={130} />
        </div>
        <p className="mt-3 text-small text-muted">
          예상 매출·비용은 사업계획서 기준 추정치로 표시되며 확정 수치가
          아닙니다.
        </p>
      </section>
      <div className="flex flex-col gap-4">
        <section aria-label="비공개 항목" className={panel}>
          <h3 className="text-lead font-bold">비공개 항목</h3>
          <ul className="mt-3 list-disc space-y-1.5 pl-5 text-small text-foreground/85">
            {view.privateItems.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>
        <section aria-label="공개 정보 검토" className={panel}>
          <h3 className="text-lead font-bold">공개 정보 검토</h3>
          {view.review ? (
            <div className="mt-3 text-small">
              <p className="font-bold text-emerald-700">검토 완료</p>
              <p className="mt-1 text-foreground/80">{view.review.findings}</p>
              <p className="mt-1 text-caption text-muted">
                {view.review.by} · {view.review.at}
              </p>
            </div>
          ) : (
            <p className="mt-3 text-small text-muted">
              아직 검토하지 않았습니다. 공개 요건 확인에서 검토 완료 처리를 할
              수 있습니다.
            </p>
          )}
        </section>
      </div>
    </div>
  );

  const schedulePanel = (
    <section aria-label="청약 일정" className={`${panel} max-w-[720px]`}>
      <h3 className="text-lead font-bold">청약 일정</h3>
      <div className="mt-3">
        <InfoRows
          labelWidth={150}
          rows={
            view.schedule
              ? [
                  ["청약 개시", view.schedule.openAt],
                  ["청약 마감", view.schedule.closeAt],
                  [
                    "공개 처리",
                    `${view.schedule.scheduledBy} · ${view.schedule.scheduledAt}`,
                  ],
                ]
              : [
                  ["예정 청약 기간", view.plannedPeriod],
                  ["공개 처리", "아직 공개하지 않았습니다."],
                ]
          }
        />
      </div>
      {view.phase === "SCHEDULED" && (
        <button
          type="button"
          onClick={() => open("cancel")}
          className="mt-4 h-10 rounded-lg border border-line px-4 text-small font-bold text-foreground/80 transition hover:border-up hover:text-up"
        >
          공개 예약 취소
        </button>
      )}
      {(view.phase === "OPEN" || view.phase === "CLOSED") && (
        <p className="mt-3 text-small text-muted">
          청약이 시작된 상품은 공개를 취소할 수 없습니다.
        </p>
      )}
    </section>
  );

  const historyPanel =
    view.history.length === 0 ? (
      <Empty>처리 이력이 없습니다.</Empty>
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
    prospectus: prospectusPanel,
    risk: riskPanel,
    public: publicPanel,
    schedule: schedulePanel,
    history: historyPanel,
  };

  const dialogTitle: Record<Exclude<Mode, "preview">, string> = {
    edit: "공개 정보 편집",
    review: "투자자 공개 정보 검토 완료",
    publish: "상품을 공개할까요?",
    cancel: "공개 예약을 취소할까요?",
  };

  return (
    <section
      aria-label={`${view.title} 상세`}
      className="rounded-2xl border border-line bg-white px-6 py-5 shadow-card"
    >
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-baseline gap-3">
          <h2 className="text-title-lg font-bold">공모상품 상세</h2>
          <span className="text-small tabular-nums text-muted">
            ({view.productNo})
          </span>
          <PublishPill phase={view.phase} />
          <SubscriptionPill phase={view.phase} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!notPublished}
            title={
              notPublished
                ? undefined
                : "공개된 상품의 정보는 수정할 수 없습니다."
            }
            onClick={() => open("edit")}
            className={`${buttonBase} border border-line bg-white text-foreground/85 hover:border-accent hover:text-accent`}
          >
            <EditIcon className="h-4 w-4" />
            공개 정보 편집
          </button>
          <button
            type="button"
            disabled={!view.prospectus}
            title={
              view.prospectus ? undefined : "공개 정보를 먼저 등록해 주세요."
            }
            onClick={() => setMode("preview")}
            className={`${buttonBase} border border-line bg-white text-foreground/85 hover:border-accent hover:text-accent`}
          >
            <MonitorIcon className="h-4 w-4" />
            MTS 미리보기
          </button>
          <button
            type="button"
            disabled={publishDisabled}
            title={publishDisabled ? publishReason : undefined}
            onClick={() => open("publish")}
            className={`${buttonBase} bg-accent text-white shadow-[0_4px_12px_rgb(36_130_197/0.25)] hover:brightness-95`}
          >
            <CheckIcon className="h-4 w-4" />
            상품 공개
          </button>
        </div>
      </header>

      <div
        role="tablist"
        aria-label="공모상품 상세 구분"
        className="mt-5 flex flex-wrap gap-1 border-b border-line"
      >
        {tabs.map((item) => {
          const selected = item.key === tab;
          return (
            <button
              key={item.key}
              id={`publish-tab-${item.key}`}
              role="tab"
              type="button"
              aria-selected={selected}
              aria-controls="publish-tabpanel"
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
        id="publish-tabpanel"
        role="tabpanel"
        aria-labelledby={`publish-tab-${tab}`}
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

      {mode === "preview" && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4"
          onClick={() => setMode(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="MTS 미리보기"
            onClick={(event) => event.stopPropagation()}
            className="max-h-[85vh] w-full max-w-[370px] overflow-y-auto rounded-[1.5rem] bg-white px-4 py-4 shadow-lift"
          >
            <div className="mb-4 grid grid-cols-[1fr_auto_1fr] items-center">
              <button
                type="button"
                onClick={() => setMode(null)}
                aria-label="뒤로"
                className="justify-self-start text-title"
              >
                ‹
              </button>
              <h2 className="text-title font-bold">MTS 미리보기</h2>
              <button
                type="button"
                onClick={() => setMode(null)}
                className="justify-self-end text-small text-muted"
              >
                닫기
              </button>
            </div>
            {preview}
          </div>
        </div>
      )}

      {mode && mode !== "preview" && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4"
          onClick={() => setMode(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="publish-dialog-title"
            onClick={(event) => event.stopPropagation()}
            className="max-h-[92vh] w-full max-w-[560px] overflow-y-auto rounded-2xl bg-white px-6 py-6 shadow-lift"
          >
            <h2 id="publish-dialog-title" className="text-title font-bold">
              {dialogTitle[mode]}
            </h2>
            <p className="mt-1 text-small text-muted">
              {view.productNo} · {view.title}
            </p>

            {mode === "edit" && (
              <div className="mt-4 flex flex-col gap-4">
                <label className="flex flex-col gap-1.5 text-small font-bold">
                  투자설명서 요약
                  <textarea
                    value={summary}
                    maxLength={SUMMARY_MAX}
                    onChange={(event) => setSummary(event.target.value)}
                    rows={4}
                    className={`${textareaClass} font-normal`}
                  />
                </label>
                <label className="flex flex-col gap-1.5 text-small font-bold">
                  투자위험 고지
                  <textarea
                    value={riskNotice}
                    maxLength={RISK_NOTICE_MAX}
                    onChange={(event) => setRiskNotice(event.target.value)}
                    rows={6}
                    className={`${textareaClass} font-normal`}
                  />
                </label>
                <p className="text-small text-muted">
                  최소 성립 조건 고지문은 확정한 발행·공모 조건으로 자동
                  생성됩니다. 투자설명서 파일은 시연용 정보로 기록됩니다.
                </p>
              </div>
            )}
            {mode === "review" && (
              <label className="mt-4 flex flex-col gap-1.5 text-small font-bold">
                검토 의견 (필수)
                <textarea
                  value={findings}
                  maxLength={FINDINGS_MAX}
                  onChange={(event) => setFindings(event.target.value)}
                  rows={4}
                  placeholder="공개되는 정보가 승인된 내용과 같은지 확인한 결과를 적어 주세요."
                  className={`${textareaClass} font-normal`}
                />
              </label>
            )}
            {mode === "publish" && (
              <div className="mt-4 flex flex-col gap-4">
                <p className="rounded-xl bg-brand-soft px-4 py-3 text-small">
                  공개하면 MTS에 상품 정보가 게시되고, 청약 개시 일시에 청약이
                  시작됩니다. 개시 전에는 공개 예약을 취소할 수 있습니다.
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="flex flex-col gap-1.5 text-small font-bold">
                    청약 개시 일시
                    <input
                      type="datetime-local"
                      value={openAt}
                      onChange={(event) => setOpenAt(event.target.value)}
                      className="h-11 rounded-lg border border-line px-3 text-body font-normal outline-none focus:border-accent"
                    />
                  </label>
                  <label className="flex flex-col gap-1.5 text-small font-bold">
                    청약 마감 일시
                    <input
                      type="datetime-local"
                      value={closeAt}
                      onChange={(event) => setCloseAt(event.target.value)}
                      className="h-11 rounded-lg border border-line px-3 text-body font-normal outline-none focus:border-accent"
                    />
                  </label>
                </div>
              </div>
            )}
            {mode === "cancel" && (
              <p className="mt-4 rounded-xl bg-brand-soft px-4 py-3 text-small">
                MTS 게시가 내려가고 공개 대기 상태로 돌아갑니다. 청약 개시 전의
                공개 예약만 취소할 수 있습니다.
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
                취소
              </button>
              <button
                type="button"
                onClick={submit}
                disabled={pending}
                className={`h-11 flex-1 rounded-xl text-body font-bold text-white transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-40 ${
                  mode === "cancel" ? "bg-up" : "bg-accent"
                }`}
              >
                {pending
                  ? "처리 중…"
                  : mode === "edit"
                    ? "저장"
                    : mode === "review"
                      ? "검토 완료"
                      : mode === "publish"
                        ? "상품 공개"
                        : "예약 취소"}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
