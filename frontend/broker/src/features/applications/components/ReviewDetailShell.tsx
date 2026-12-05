import {
  useEffect,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from "react";
import {
  confirmReviewAction,
  rejectAction,
  requestSupplementAction,
} from "../actions";
import type { DetailTab } from "../query";
import type { ActionResult } from "../types";

interface ReviewDetailShellProps {
  applicationId: string;
  title: string;
  subtitle: ReactNode;
  initialTab: DetailTab;
  docCount: number;
  canSupplement: boolean;
  canReject: boolean;
  canConfirm: boolean;
  confirmDisabledReason: string;
  rejectDisabledReason: string;
  /** 승인 조달금액 입력의 기준값 */
  desiredAmountWon: string;
  unitPriceWon: string;
  valuationAmountWon?: string;
  panels: Record<DetailTab, ReactNode>;
}

type Mode = "supplement" | "reject" | "confirm";

const REASON_MAX = 500;

export function ReviewDetailShell({
  applicationId,
  title,
  subtitle,
  initialTab,
  docCount,
  canSupplement,
  canReject,
  canConfirm,
  confirmDisabledReason,
  rejectDisabledReason,
  desiredAmountWon,
  unitPriceWon,
  valuationAmountWon,
  panels,
}: ReviewDetailShellProps) {
  const [tab, setTab] = useState<DetailTab>(initialTab);
  const [mode, setMode] = useState<Mode | null>(null);
  const [reason, setReason] = useState("");
  const [approvedAmount, setApprovedAmount] = useState(desiredAmountWon);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const reasonRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!mode) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMode(null);
    };
    document.addEventListener("keydown", handleKey);
    reasonRef.current?.focus();
    return () => document.removeEventListener("keydown", handleKey);
  }, [mode]);

  function open(next: Mode) {
    setReason("");
    setApprovedAmount(desiredAmountWon);
    setError(null);
    setDone(null);
    setMode(next);
  }

  function submit() {
    if (!mode) return;
    setError(null);
    startTransition(async () => {
      const result: ActionResult =
        mode === "supplement"
          ? await requestSupplementAction(applicationId, reason)
          : mode === "reject"
            ? await rejectAction(applicationId, reason)
            : await confirmReviewAction(applicationId, approvedAmount, reason);
      if (result.ok) {
        setDone(
          mode === "supplement"
            ? "보완을 요청했습니다. 기업이 보완 자료를 제출하면 다시 심사 대기로 돌아옵니다."
            : mode === "reject"
              ? "반려 처리했습니다. 기업 웹에 결과가 반영됩니다."
              : "승인했습니다. 상품 설정에서 조회할 수 있습니다.",
        );
        setMode(null);
      } else {
        setError(result.message);
      }
    });
  }

  const tabs: Array<{ key: DetailTab; label: string }> = [
    { key: "info", label: "사업 정보" },
    { key: "docs", label: `제출 서류 (${docCount})` },
    { key: "review", label: "심사 검토" },
    { key: "valuation", label: "가치평가" },
    { key: "history", label: "심사 이력" },
  ];

  const buttonBase =
    "flex h-11 items-center gap-1.5 rounded-lg px-5 text-body font-bold transition disabled:cursor-not-allowed disabled:opacity-40";

  return (
    <section
      aria-label={`${title} 상세`}
      className="flex min-w-0 flex-col rounded-2xl border border-line bg-white px-6 py-5 shadow-card"
    >
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-title font-bold">{title}</h2>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-small text-foreground/80">
            {subtitle}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={!canSupplement}
            onClick={() => open("supplement")}
            className={`${buttonBase} border border-line bg-white text-foreground/85 hover:border-accent hover:text-accent`}
          >
            보완 요청
          </button>
          <button
            type="button"
            disabled={!canReject}
            title={canReject ? undefined : rejectDisabledReason}
            onClick={() => open("reject")}
            className={`${buttonBase} border border-line bg-white text-foreground/85 hover:border-up hover:text-up`}
          >
            반려
          </button>
          <button
            type="button"
            disabled={!canConfirm}
            title={canConfirm ? undefined : confirmDisabledReason}
            onClick={() => open("confirm")}
            className={`${buttonBase} bg-accent text-white shadow-[0_4px_12px_rgb(36_130_197/0.25)] hover:brightness-95`}
          >
            승인
          </button>
        </div>
      </header>

      <div
        role="tablist"
        aria-label="사업 심사 상세"
        className="mt-5 flex flex-wrap gap-1 border-b border-line"
      >
        {tabs.map((item) => {
          const selected = item.key === tab;
          return (
            <button
              key={item.key}
              id={`review-tab-${item.key}`}
              role="tab"
              type="button"
              aria-selected={selected}
              aria-controls="review-tabpanel"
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
        id="review-tabpanel"
        role="tabpanel"
        aria-labelledby={`review-tab-${tab}`}
        className="mt-5"
      >
        {panels[tab]}
      </div>

      {done && (
        <p
          role="status"
          className="fixed bottom-6 right-6 z-50 rounded-xl bg-navy px-5 py-3 text-small font-medium text-white shadow-lift"
        >
          {done}
          <button
            type="button"
            onClick={() => setDone(null)}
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
            aria-labelledby="review-dialog-title"
            onClick={(event) => event.stopPropagation()}
            className="w-full max-w-[460px] rounded-2xl bg-white px-6 py-6 shadow-lift"
          >
            <h2 id="review-dialog-title" className="text-title font-bold">
              {mode === "supplement"
                ? "보완을 요청할까요?"
                : mode === "reject"
                  ? "사업 심사를 반려할까요?"
                  : "사업 심사를 승인할까요?"}
            </h2>
            <p className="mt-1 text-small text-muted">{title}</p>

            {mode === "confirm" ? (
              <div className="mt-4 flex flex-col gap-4">
                <p className="rounded-xl bg-brand-soft px-4 py-3 text-small">
                  승인하면 발행 신청 단계로 넘어가며 되돌릴 수 없습니다. 서류
                  확인, 요건 체크리스트, IP 가치평가 승인이 모두 끝나 있어야
                  합니다.
                </p>
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="review-approved-amount"
                    className="text-small font-bold"
                  >
                    승인 조달금액 (원)
                  </label>
                  <input
                    id="review-approved-amount"
                    inputMode="numeric"
                    value={approvedAmount}
                    onChange={(event) =>
                      setApprovedAmount(event.target.value.replace(/\D/g, ""))
                    }
                    className="h-11 rounded-xl border border-line px-4 text-body tabular-nums outline-none transition focus:border-accent"
                  />
                  <p className="text-caption text-muted">
                    {approvedAmount
                      ? `${Number(approvedAmount).toLocaleString("ko-KR")}원 · `
                      : ""}
                    기업 희망 {Number(desiredAmountWon).toLocaleString("ko-KR")}
                    원 이하
                    {valuationAmountWon
                      ? `, 가치평가 ${Number(valuationAmountWon).toLocaleString("ko-KR")}원 이하`
                      : ""}
                    , 1좌 {Number(unitPriceWon).toLocaleString("ko-KR")}원의
                    배수
                  </p>
                </div>
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="review-approve-reason"
                    className="text-small font-bold"
                  >
                    승인 사유 (필수)
                  </label>
                  <textarea
                    id="review-approve-reason"
                    ref={reasonRef}
                    value={reason}
                    maxLength={REASON_MAX}
                    onChange={(event) => setReason(event.target.value)}
                    rows={3}
                    placeholder="승인 근거를 입력하세요. 승인 이력에 남습니다."
                    className="resize-none rounded-xl border border-line bg-[#f4f7fb] px-4 py-3 text-body outline-none transition focus:border-accent focus:bg-white focus:shadow-[0_0_0_3px_rgb(36_130_197/0.12)]"
                  />
                </div>
              </div>
            ) : (
              <div className="mt-4 flex flex-col gap-1.5">
                <label
                  htmlFor="review-reject-reason"
                  className="text-small font-bold"
                >
                  {mode === "supplement" ? "보완 요청 사유" : "반려 사유"}{" "}
                  (필수)
                </label>
                <textarea
                  id="review-reject-reason"
                  ref={reasonRef}
                  value={reason}
                  maxLength={REASON_MAX}
                  onChange={(event) => setReason(event.target.value)}
                  rows={4}
                  placeholder={
                    mode === "supplement"
                      ? "기업에 전달될 보완 요청 내용을 입력하세요."
                      : "기업에 전달될 반려 사유를 입력하세요."
                  }
                  className="resize-none rounded-xl border border-line bg-[#f4f7fb] px-4 py-3 text-body outline-none transition focus:border-accent focus:bg-white focus:shadow-[0_0_0_3px_rgb(36_130_197/0.12)]"
                />
                <p className="text-right text-caption tabular-nums text-muted">
                  {reason.length} / {REASON_MAX}
                </p>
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
                disabled={
                  pending ||
                  reason.trim() === "" ||
                  (mode === "confirm" && approvedAmount === "")
                }
                className={`h-11 flex-1 rounded-xl text-body font-bold text-white transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-40 ${
                  mode === "reject" ? "bg-up" : "bg-accent"
                }`}
              >
                {pending
                  ? "처리 중…"
                  : mode === "supplement"
                    ? "보완 요청"
                    : mode === "reject"
                      ? "반려 확정"
                      : "승인"}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
