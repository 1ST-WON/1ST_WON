import { useEffect, useState, useTransition, type ReactNode } from "react";
import type { HistoryEntry } from "@/features/applications/types";
import { formatKstDateTime } from "@/shared/lib/datetime";
import { formatUnits, formatWon, percentOfWon } from "@/shared/lib/money";
import { CheckIcon } from "@/shared/ui/icons";
import {
  confirmConditionsAction,
  requestReviewAction,
  saveDraftAction,
} from "../actions";
import { POLICY, deriveOffer } from "../rules";
import {
  MEMO_MAX,
  type ActionResult,
  type TermCheck,
  type TermStatus,
  type TermsDraft,
} from "../types";

type TabKey = "terms" | "limit" | "rights" | "fees" | "history";
type Mode = "request" | "confirm";
type Rows = Array<[string, string]>;

export interface TermsView {
  productNo: string;
  title: string;
  status: TermStatus;
  termsVersion: number;
  basic: Rows;
  draft: TermsDraft;
  locked: boolean;
  checks: TermCheck[];
  rightRows: Rows;
  history: HistoryEntry[];
}

const panel = "rounded-xl border border-line bg-white px-5 py-4";
const inputClass =
  "h-9 rounded-lg border border-line bg-white px-2.5 text-small outline-none transition focus:border-accent disabled:bg-[#f4f6fa] disabled:text-muted";

const dialogCopy: Record<
  Mode,
  { title: string; body: string; confirm: string; success: string }
> = {
  request: {
    title: "승인 대기로 검토를 요청할까요?",
    body: "검토 항목이 모두 충족된 조건만 요청할 수 있습니다. 요청 후 조건을 고치면 조건 검토 중으로 돌아갑니다.",
    confirm: "검토 요청",
    success: "검토를 요청했습니다. 승인 대기 상태입니다.",
  },
  confirm: {
    title: "발행·공모 조건을 확정할까요?",
    body: "확정 당시의 공모 조건 버전과 체결 계약 버전이 함께 저장되고, 이후에는 조건을 바꿀 수 없습니다. 확정한 조건은 증권신고 단계에서 사용됩니다.",
    confirm: "조건 확정",
    success: "조건을 확정했습니다. 증권신고 단계로 넘어갈 수 있습니다.",
  },
};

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
          <dd className="px-3 py-2.5 font-medium">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function FormRow({
  label,
  children,
  labelWidth = 120,
}: {
  label: string;
  children: ReactNode;
  labelWidth?: number;
}) {
  return (
    <div
      style={{ gridTemplateColumns: `${labelWidth}px 1fr` }}
      className="grid items-center border-b border-line/70 text-small last:border-0"
    >
      <dt className="self-stretch bg-[#f4f6fa] px-3 py-2.5 text-muted">
        {label}
      </dt>
      <dd className="flex flex-wrap items-center gap-2 px-3 py-1.5">
        {children}
      </dd>
    </div>
  );
}

const digitsOnly = (value: string) =>
  value.replace(/[^0-9]/g, "").replace(/^0+/, "");

export function TermsDetailClient({ view }: { view: TermsView }) {
  const [tab, setTab] = useState<TabKey>("terms");
  const [draft, setDraft] = useState<TermsDraft>(view.draft);
  const [mode, setMode] = useState<Mode | null>(null);
  const [message, setMessage] = useState<{
    tone: "ok" | "error";
    text: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const editable = !view.locked;
  const dirty = JSON.stringify(draft) !== JSON.stringify(view.draft);
  const unsavedReason = "변경한 내용을 먼저 임시 저장해 주세요.";

  // 목표 모집금액과 개인 한도는 입력한 1좌 금액·모집 좌수에서 바로 계산한다.
  const derived = deriveOffer(draft);
  const dash = "-";
  const targetLabel = derived ? formatWon(derived.targetWon) : dash;
  const limitUnitsLabel = derived ? formatUnits(derived.limitUnits) : dash;
  const limitWonLabel = derived ? formatWon(derived.limitWon) : dash;

  useEffect(() => {
    if (!mode) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMode(null);
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [mode]);

  function patch(next: Partial<TermsDraft>) {
    setDraft((current) => ({ ...current, ...next }));
  }

  function handle(result: ActionResult, success: string) {
    if (result.ok) {
      setMessage({ tone: "ok", text: success });
      setMode(null);
    } else if (mode) {
      setError(result.message);
    } else {
      setMessage({ tone: "error", text: result.message });
    }
  }

  function save() {
    setMessage(null);
    startTransition(async () => {
      handle(
        await saveDraftAction(view.productNo, draft),
        "임시 저장했습니다.",
      );
    });
  }

  function submit() {
    if (!mode) return;
    setError(null);
    startTransition(async () => {
      const result =
        mode === "request"
          ? await requestReviewAction(view.productNo)
          : await confirmConditionsAction(view.productNo);
      handle(result, dialogCopy[mode].success);
    });
  }

  const tabs: Array<{ key: TabKey; label: string }> = [
    { key: "terms", label: "발행 조건" },
    { key: "limit", label: "공모 한도" },
    { key: "rights", label: "투자자 권리" },
    { key: "fees", label: "수수료" },
    { key: "history", label: "검토 이력" },
  ];

  const buttonBase =
    "flex h-11 items-center gap-2 rounded-lg px-5 text-body font-bold transition disabled:cursor-not-allowed disabled:opacity-40";

  const requestDisabled = view.status !== "REVIEWING" || dirty;
  const confirmDisabled = view.status !== "PENDING" || dirty;
  const requestReason =
    view.status === "CONFIRMED"
      ? "이미 확정된 조건입니다."
      : view.status === "PENDING"
        ? "이미 검토를 요청했습니다."
        : unsavedReason;
  const confirmReason =
    view.status === "CONFIRMED"
      ? "이미 확정된 조건입니다."
      : view.status === "REVIEWING"
        ? "먼저 검토를 요청해 주세요."
        : unsavedReason;

  const limitSummary: Rows = [
    ["개인 누적 청약한도", `${POLICY.individualLimitPercent}%`],
    ["개인 최대 청약 좌수", limitUnitsLabel],
    ["개인 최대 청약금액", limitWonLabel],
    ["매매 중개 수수료", `편도 ${POLICY.brokerageFeePercent}%`],
    ["발행 주선 수수료", `${POLICY.issuanceFeePercent}%`],
    ["증거금률", `${POLICY.marginRatePercent}%`],
    ["최소 성립 비율", `${POLICY.minSuccessRatePercent}%`],
  ];

  const termsPanel = (
    <div className="grid items-start gap-4 xl:grid-cols-[1fr_1.4fr_1fr]">
      <div className="flex flex-col gap-4">
        <section aria-label="기본 정보" className={panel}>
          <h3 className="text-lead font-bold">기본 정보</h3>
          <div className="mt-3">
            <InfoRows rows={view.basic} labelWidth={130} />
          </div>
        </section>
        <section aria-label="공모 한도 요약" className={panel}>
          <h3 className="text-lead font-bold">공모 한도 요약</h3>
          <div className="mt-3">
            <InfoRows rows={limitSummary} labelWidth={130} />
          </div>
        </section>
      </div>

      <section aria-label="발행·공모 조건" className={panel}>
        <h3 className="text-lead font-bold">발행·공모 조건</h3>
        <dl className="mt-3">
          <div className="grid grid-cols-[130px_1fr] border-b border-line/70 text-small">
            <dt className="bg-[#f4f6fa] px-3 py-2.5 text-muted">
              목표 모집금액
            </dt>
            <dd className="px-3 py-2.5 font-medium">{targetLabel}</dd>
          </div>
          <FormRow label="1좌 금액" labelWidth={130}>
            <input
              inputMode="numeric"
              value={draft.unitPriceWon}
              disabled={!editable}
              onChange={(event) =>
                patch({ unitPriceWon: digitsOnly(event.target.value) })
              }
              aria-label="1좌 금액(원)"
              className={`${inputClass} w-36 text-right tabular-nums`}
            />
            <span className="text-muted">원</span>
          </FormRow>
          <FormRow label="총 모집 좌수" labelWidth={130}>
            <input
              inputMode="numeric"
              value={draft.units}
              disabled={!editable}
              onChange={(event) =>
                patch({ units: digitsOnly(event.target.value) })
              }
              aria-label="총 모집 좌수"
              className={`${inputClass} w-36 text-right tabular-nums`}
            />
            <span className="text-muted">좌</span>
          </FormRow>
          {[
            ["최소 성립 비율", `${POLICY.minSuccessRatePercent}%`],
            ["증거금률", `${POLICY.marginRatePercent}%`],
            ["청약 대상", POLICY.subscriberType],
          ].map(([label, value]) => (
            <div
              key={label}
              className="grid grid-cols-[130px_1fr] border-b border-line/70 text-small"
            >
              <dt className="bg-[#f4f6fa] px-3 py-2.5 text-muted">{label}</dt>
              <dd className="px-3 py-2.5 font-medium">{value}</dd>
            </div>
          ))}
          <FormRow label="청약 기간" labelWidth={130}>
            <input
              type="date"
              value={draft.offerFrom}
              disabled={!editable}
              onChange={(event) => patch({ offerFrom: event.target.value })}
              aria-label="청약 시작일"
              className={inputClass}
            />
            <span aria-hidden="true" className="text-muted">
              ~
            </span>
            <input
              type="date"
              value={draft.offerTo}
              disabled={!editable}
              onChange={(event) => patch({ offerTo: event.target.value })}
              aria-label="청약 종료일"
              className={inputClass}
            />
          </FormRow>
          <FormRow label="배정 예정일" labelWidth={130}>
            <input
              type="date"
              value={draft.allocationDate}
              disabled={!editable}
              onChange={(event) =>
                patch({ allocationDate: event.target.value })
              }
              aria-label="배정 예정일"
              className={inputClass}
            />
          </FormRow>
          <FormRow label="납입 마감일" labelWidth={130}>
            <input
              type="date"
              value={draft.paymentDate}
              disabled={!editable}
              onChange={(event) => patch({ paymentDate: event.target.value })}
              aria-label="납입 마감일"
              className={inputClass}
            />
          </FormRow>
          {[
            ["배정 방식", POLICY.allocationMethod],
            ["환불 조건", POLICY.refundCondition],
          ].map(([label, value]) => (
            <div
              key={label}
              className="grid grid-cols-[130px_1fr] border-b border-line/70 text-small"
            >
              <dt className="bg-[#f4f6fa] px-3 py-2.5 text-muted">{label}</dt>
              <dd className="px-3 py-2.5 font-medium">{value}</dd>
            </div>
          ))}
          <div className="grid grid-cols-[130px_1fr] text-small">
            <dt className="bg-[#f4f6fa] px-3 py-2.5 text-muted">
              조건 설정 메모
            </dt>
            <dd className="px-3 py-2">
              <textarea
                value={draft.memo}
                disabled={!editable}
                maxLength={MEMO_MAX}
                onChange={(event) => patch({ memo: event.target.value })}
                rows={3}
                aria-label="조건 설정 메모"
                placeholder={
                  editable
                    ? "조건 설정 근거나 협의 내용을 적어 주세요."
                    : "작성된 메모가 없습니다."
                }
                className="w-full resize-none rounded-lg border border-line bg-white px-2.5 py-2 text-small outline-none transition focus:border-accent disabled:bg-[#f4f6fa]"
              />
            </dd>
          </div>
        </dl>
      </section>

      <section aria-label="조건 검토 요약" className={panel}>
        <h3 className="text-lead font-bold">조건 검토 요약</h3>
        <ul className="mt-3">
          {view.checks.map((check) => (
            <li
              key={check.id}
              className="grid grid-cols-[1fr] border-b border-line/70 py-2.5 text-small last:border-0"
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
                <span className="sr-only">{check.ok ? "충족" : "미충족"}</span>
              </p>
              <p
                className={`mt-1 pl-7 ${check.ok ? "text-foreground/80" : "font-medium text-up"}`}
              >
                {check.detail}
              </p>
            </li>
          ))}
        </ul>
        <p className="mt-3 rounded-lg bg-[#f4f6fa] px-3 py-2.5 text-caption text-muted">
          검토 항목은 임시 저장한 내용 기준으로 판정됩니다. 모든 항목을 충족해야
          검토 요청과 조건 확정을 할 수 있습니다.
        </p>
      </section>
    </div>
  );

  const limitPanel = (
    <section aria-label="공모 한도" className={`${panel} max-w-[720px]`}>
      <h3 className="text-lead font-bold">공모 한도</h3>
      <div className="mt-3">
        <InfoRows
          labelWidth={160}
          rows={[
            ["청약 대상", POLICY.subscriberType],
            [
              "개인 누적 청약한도",
              `모집 좌수의 ${POLICY.individualLimitPercent}% (정수 좌 기준)`,
            ],
            ["개인 최대 청약 좌수", limitUnitsLabel],
            ["개인 최대 청약금액", limitWonLabel],
            ["증거금률", `${POLICY.marginRatePercent}%`],
            ["배정 방식", POLICY.allocationMethod],
            ["모집 미달 처리", POLICY.refundCondition],
            ["부분 발행", POLICY.partialIssuance],
          ]}
        />
      </div>
      <p className="mt-3 text-small text-muted">
        한도·증거금률·배정 방식은 12/2 시연 정책으로 고정된 값이며 법정 공통
        기준이 아닙니다. 모집 좌수와 1좌 금액을 바꾸면 개인 최대 청약 좌수와
        금액이 자동으로 다시 계산됩니다.
      </p>
    </section>
  );

  const rightsPanel = (
    <section aria-label="투자자 권리" className={`${panel} max-w-[720px]`}>
      <h3 className="text-lead font-bold">투자자 권리</h3>
      <div className="mt-3">
        <InfoRows rows={view.rightRows} labelWidth={160} />
      </div>
      <p className="mt-3 text-small text-muted">
        투자자 권리와 이익배분율은 체결된 투자계약을 따르며 이 화면에서 수정할
        수 없습니다.
      </p>
    </section>
  );

  const feesPanel = (
    <section aria-label="수수료" className={`${panel} max-w-[720px]`}>
      <h3 className="text-lead font-bold">수수료</h3>
      <div className="mt-3">
        <InfoRows
          labelWidth={160}
          rows={[
            ["발행 주선 수수료율", `${POLICY.issuanceFeePercent}%`],
            [
              "발행 주선 수수료 계산 기준",
              "확정 조달금액(최종 발행 좌수 × 1좌 금액)",
            ],
            [
              "발행 주선 수수료(목표 기준 예상)",
              derived
                ? formatWon(
                    percentOfWon(
                      derived.targetWon,
                      Number(POLICY.issuanceFeePercent),
                    ),
                  )
                : dash,
            ],
            ["매매 중개 수수료율", `편도 ${POLICY.brokerageFeePercent}%`],
            [
              "매매 중개 수수료 계산 기준",
              "체결별 거래대금 × 0.2%, 원 미만 내림",
            ],
            ["매매 중개 수수료 예시", "체결대금 1억 원당 편도 20만 원"],
          ]}
        />
      </div>
      <p className="mt-3 text-small text-muted">
        수수료율은 시연 정책으로 고정된 값이며 공모에 기록됩니다. 미발행 시에는
        수수료를 부과하지 않습니다.
      </p>
    </section>
  );

  const historyPanel =
    view.history.length === 0 ? (
      <p className={`${panel} py-12 text-center text-body text-muted`}>
        검토 이력이 없습니다.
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
    terms: termsPanel,
    limit: limitPanel,
    rights: rightsPanel,
    fees: feesPanel,
    history: historyPanel,
  };

  return (
    <section
      aria-label={`${view.title} 조건 상세`}
      className="rounded-2xl border border-line bg-white px-6 py-5 shadow-card"
    >
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-title-lg font-bold">조건 상세</h2>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!editable || pending || !dirty}
            title={
              !editable
                ? "확정된 조건은 수정할 수 없습니다."
                : !dirty
                  ? "변경한 내용이 없습니다."
                  : undefined
            }
            onClick={save}
            className={`${buttonBase} border border-line bg-white text-foreground/85 hover:border-accent hover:text-accent`}
          >
            {pending && !mode ? "저장 중…" : "임시 저장"}
          </button>
          <button
            type="button"
            disabled={requestDisabled}
            title={requestDisabled ? requestReason : undefined}
            onClick={() => {
              setError(null);
              setMode("request");
            }}
            className={`${buttonBase} border border-line bg-white text-foreground/85 hover:border-accent hover:text-accent`}
          >
            검토 요청
          </button>
          <button
            type="button"
            disabled={confirmDisabled}
            title={confirmDisabled ? confirmReason : undefined}
            onClick={() => {
              setError(null);
              setMode("confirm");
            }}
            className={`${buttonBase} bg-accent text-white shadow-[0_4px_12px_rgb(36_130_197/0.25)] hover:brightness-95`}
          >
            <CheckIcon className="h-4 w-4" />
            조건 확정
          </button>
        </div>
      </header>

      {!editable && (
        <p className="mt-4 rounded-xl bg-[#eef6ef] px-4 py-2.5 text-small font-medium text-emerald-800">
          확정 완료된 조건이라 수정할 수 없습니다. 입력하려면 목록에서 조건 검토
          중·승인 대기 상품을 선택해 주세요.
        </p>
      )}

      <div
        role="tablist"
        aria-label="조건 상세 구분"
        className="mt-5 flex flex-wrap gap-1 border-b border-line"
      >
        {tabs.map((item) => {
          const selected = item.key === tab;
          return (
            <button
              key={item.key}
              id={`terms-tab-${item.key}`}
              role="tab"
              type="button"
              aria-selected={selected}
              aria-controls="terms-tabpanel"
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
        id="terms-tabpanel"
        role="tabpanel"
        aria-labelledby={`terms-tab-${tab}`}
        className="mt-4"
      >
        {panels[tab]}
      </div>

      {message && (
        <p
          role={message.tone === "error" ? "alert" : "status"}
          className={`fixed bottom-6 right-6 z-50 max-w-[420px] rounded-xl px-5 py-3 text-small font-medium text-white shadow-lift ${
            message.tone === "error" ? "bg-up" : "bg-navy"
          }`}
        >
          {message.text}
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
            aria-labelledby="terms-dialog-title"
            onClick={(event) => event.stopPropagation()}
            className="w-full max-w-[460px] rounded-2xl bg-white px-6 py-6 shadow-lift"
          >
            <h2 id="terms-dialog-title" className="text-title font-bold">
              {dialogCopy[mode].title}
            </h2>
            <p className="mt-1 text-small text-muted">
              {view.productNo} · {view.title} · 공모 조건 v{view.termsVersion}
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
