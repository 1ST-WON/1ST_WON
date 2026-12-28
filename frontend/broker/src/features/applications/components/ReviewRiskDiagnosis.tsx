import { useMutation } from "@tanstack/react-query";
import { useRef } from "react";
import { BrokerApiError } from "@/shared/api/require-data";
import {
  ChevronRightIcon,
  ClipboardCheckIcon,
  FileTextIcon,
  InfoCircleIcon,
  LayersIcon,
} from "@/shared/ui/icons";
import { diagnoseProjectRisk } from "../api";
import styles from "./ReviewRiskDiagnosis.module.css";

const reviewSteps = [
  {
    title: "사업 계획 검토",
    detail: "사업 일정과 판매 가정",
    Icon: FileTextIcon,
  },
  { title: "자금 계획 분석", detail: "총사업비와 자금 용도", Icon: LayersIcon },
  { title: "증빙 확인", detail: "제출된 증빙 유형", Icon: ClipboardCheckIcon },
];

function scoreColor(percent: number) {
  const midpoint = 50;
  const midpointWeight =
    percent <= midpoint ? percent * 2 : (100 - percent) * 2;
  const endpoint = percent <= midpoint ? "--risk-low" : "--risk-high";
  return `color-mix(in oklab, var(--risk-middle) ${midpointWeight}%, var(${endpoint}))`;
}

export function ReviewRiskDiagnosis({ id }: { id: string }) {
  const inFlight = useRef(false);
  const { data, error, isPending, mutate } = useMutation({
    mutationFn: () => diagnoseProjectRisk(id),
    retry: false,
    onSettled: () => {
      inFlight.current = false;
    },
  });

  function diagnose() {
    if (inFlight.current) return;
    inFlight.current = true;
    mutate();
  }

  const denied =
    error instanceof BrokerApiError &&
    (error.status === 401 || error.status === 403);
  const actionLabel = isPending
    ? "위험도 진단 중…"
    : error && !denied
      ? "다시 시도"
      : data
        ? "다시 진단하기"
        : "위험도 진단하기";

  return (
    <section
      aria-label="AI 예비 위험도"
      className="@container overflow-hidden rounded-2xl border border-line bg-white shadow-card"
    >
      <header
        className={`${styles.header} flex flex-wrap items-center justify-between gap-4 px-4 py-5 text-white @sm:px-6`}
      >
        <div className="flex min-w-0 items-center gap-3.5">
          <span
            aria-hidden="true"
            className="grid size-12 shrink-0 place-items-center rounded-xl border border-cyan-100/40 bg-cyan-100/15 text-cyan-100 shadow-sm @sm:size-14"
          >
            <ClipboardCheckIcon className="size-6" />
          </span>
          <div>
            <h3 className="text-lg font-bold text-white @sm:text-title">
              사업 심사 AI 에이전트
            </h3>
            <p className="mt-1 text-body font-medium text-slate-300">
              제출 자료 기반 예비 위험도 진단
            </p>
          </div>
        </div>
        <button
          type="button"
          className="group flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-white/30 bg-[#e3f5ff] px-4 text-body font-bold text-navy shadow-md motion-safe:transition-colors enabled:hover:bg-white disabled:cursor-not-allowed disabled:bg-white/15 disabled:text-white/90 @sm:w-auto"
          disabled={isPending || denied}
          data-reviewer-risk
          onClick={diagnose}
        >
          {isPending && (
            <span
              aria-hidden="true"
              className="size-3.5 rounded-full border-2 border-white/30 border-t-white motion-safe:animate-spin"
            />
          )}
          {actionLabel}
          {!isPending && !denied && (
            <ChevronRightIcon
              aria-hidden="true"
              className="size-4 shrink-0 motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5"
            />
          )}
        </button>
      </header>
      {isPending && (
        <div
          data-reviewer-risk-pending
          className="space-y-3 border-t border-line bg-brand-soft/45 px-4 py-4 @sm:px-5"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <p role="status" className="text-small font-bold text-navy">
              사업 심사 AI 에이전트가 위험 요인을 분석하고 있습니다.
            </p>
            <p className="text-caption text-muted">검토 순서 안내</p>
          </div>
          <ol
            aria-label="검토 순서 안내"
            className="grid gap-2 @lg:grid-cols-3"
          >
            {reviewSteps.map(({ title, detail, Icon }) => (
              <li
                key={title}
                className={`${styles.step} flex min-w-0 items-center gap-2.5 rounded-lg border border-line bg-white px-3 py-2.5`}
              >
                <span
                  aria-hidden="true"
                  className="grid size-8 shrink-0 place-items-center rounded-md bg-brand-soft text-brand"
                >
                  <Icon className="size-4" />
                </span>
                <div>
                  <p className="text-small font-semibold text-navy">{title}</p>
                  <p className="text-caption text-muted">{detail}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      )}
      {error && (
        <p
          role="alert"
          data-reviewer-risk-error
          className="border-t border-line px-4 py-4 text-up @sm:px-5"
        >
          {error instanceof BrokerApiError
            ? error.message
            : "위험도 진단 요청에 실패했습니다. 다시 시도해 주세요."}
        </p>
      )}
      {data && (
        <div
          data-reviewer-risk-result
          className={`${styles.result} space-y-4 border-t border-line p-4 @sm:p-5`}
        >
          {data.riskPercent === null ? (
            <p
              role="status"
              className="rounded-lg border border-line bg-slate-50 px-4 py-3 font-bold"
            >
              자료 부족
            </p>
          ) : (
            <div
              className={`${styles.gauge} flex flex-wrap items-end gap-x-6 gap-y-3 rounded-xl border border-brand/15 bg-[#e8f1fd] px-4 py-4 text-navy @sm:px-5`}
            >
              <p role="status" className="shrink-0">
                <span className="mb-1.5 block text-caption font-semibold">
                  AI 예비 위험도
                </span>
                <span
                  className="text-4xl leading-none font-bold tabular-nums"
                  style={{ color: scoreColor(data.riskPercent) }}
                >
                  {data.riskPercent}
                  <span className="ml-0.5 text-2xl">%</span>
                </span>
              </p>
              <div className="min-w-32 flex-1">
                <div
                  role="meter"
                  aria-label="예비 위험도"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={data.riskPercent}
                  aria-valuetext={`${data.riskPercent}%`}
                  className={`${styles.scale} h-3 overflow-hidden rounded-full`}
                >
                  <div
                    className={styles.scoreFill}
                    style={{
                      clipPath: `inset(0 ${100 - data.riskPercent}% 0 0 round 999px)`,
                    }}
                  />
                </div>
                <div
                  aria-hidden="true"
                  className="mt-2 flex justify-between gap-2 text-small font-semibold"
                >
                  <span className="[color:var(--risk-low)]">낮은 위험</span>
                  <span className="[color:var(--risk-high)]">높은 위험</span>
                </div>
              </div>
            </div>
          )}
          <div className="grid gap-3 @2xl:grid-cols-2">
            <DiagnosisNotes title="평가 근거" items={data.reasons} />
            <DiagnosisNotes
              title="추가 확인 사항"
              items={data.followUps}
              followUp
            />
          </div>
        </div>
      )}
    </section>
  );
}

function DiagnosisNotes({
  title,
  items,
  followUp = false,
}: {
  title: string;
  items: string[];
  followUp?: boolean;
}) {
  if (items.length === 0) return null;

  return (
    <div
      className={`min-w-0 overflow-hidden rounded-xl border ${followUp ? "border-stone-300 bg-stone-50" : "border-line bg-slate-50/75"}`}
    >
      <h4
        className={`flex items-center gap-2 px-4 py-3 font-bold ${followUp ? "border-b border-stone-200 bg-stone-100 text-stone-900" : "text-navy"}`}
      >
        {followUp && (
          <InfoCircleIcon
            aria-hidden="true"
            className="size-4 shrink-0 text-amber-800"
          />
        )}
        {title}
      </h4>
      <ul
        className={`divide-y px-4 pb-3 ${followUp ? "divide-stone-200" : "divide-line"}`}
      >
        {items.map((item, index) => (
          <li
            key={index}
            className={`flex items-start gap-2.5 py-2.5 leading-relaxed break-words last:pb-0 ${followUp ? "text-body font-medium text-stone-900" : "text-small text-foreground/90 first:pt-0"}`}
          >
            <span
              aria-hidden="true"
              className={`mt-2 size-2 shrink-0 ${followUp ? "rounded-sm bg-amber-700" : "rounded-full bg-brand"}`}
            />
            <span className="min-w-0">{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
