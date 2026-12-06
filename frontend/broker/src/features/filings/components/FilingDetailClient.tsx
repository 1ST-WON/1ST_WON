import {
  useEffect,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from "react";
import type { HistoryEntry } from "@/features/applications/types";
import { formatKstDateTime } from "@/shared/lib/datetime";
import { formatFileSize } from "@/shared/lib/money";
import { PDF_MAX_BYTES } from "@/shared/lib/upload";
import { ATTACHMENT_TOTAL_MAX_BYTES } from "../types";
import { AttachedFile } from "@/shared/ui/AttachedFile";
import { CheckIcon, DownloadIcon, FileTextIcon } from "@/shared/ui/icons";
import { submitFilingAction } from "../actions";
import { FilingStatusText } from "./FilingStatusText";

const ATTACHMENTS = [
  { key: "filing", label: "증권신고서", required: true },
  { key: "disclosure", label: "투자설명서", required: true },
  { key: "ipValuation", label: "IP 가치평가서", required: false },
] as const;
type AttachKey = (typeof ATTACHMENTS)[number]["key"];

type TabKey = "basic" | "filing" | "review" | "effect" | "docs" | "history";
type Mode = "submit" | "opinion";
type Rows = Array<[string, string]>;

export interface FilingView {
  productNo: string;
  title: string;
  progress: string;
  effect: string;
  canSubmit: boolean;
  basic: Rows;
  steps: Array<{
    label: string;
    state: "done" | "current" | "todo";
    note: string;
  }>;
  progressRows: Rows;
  docs: Array<{ name: string; size: string; url?: string }>;
  filingRows: Rows;
  effectRows: Rows;
  opinions: Array<{ at: string; actor: string; text: string }>;
  history: HistoryEntry[];
}

const panel = "rounded-xl border border-line bg-white px-5 py-4";
const buttonBase =
  "flex h-10 items-center gap-2 rounded-lg px-4 text-small font-medium transition disabled:cursor-not-allowed disabled:opacity-40";

const SUBMIT_COPY = {
  title: "증권 신고를 제출할까요?",
  body: "제출하면 신고 승인이 완료되고 효력이 발생합니다. 상품 설정은 잠깁니다.",
  confirm: "증권 신고 제출",
  success: "신고 승인 완료. 증권 신고가 제출되어 효력이 발생했습니다.",
};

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

function Stepper({ steps }: { steps: FilingView["steps"] }) {
  return (
    <ol className="grid grid-cols-4">
      {steps.map((step, index) => (
        <li
          key={step.label}
          className="relative flex flex-col items-center text-center"
        >
          {index > 0 && (
            <span
              aria-hidden="true"
              className={`absolute right-1/2 top-[15px] h-0.5 w-full ${steps[index - 1].state === "done" ? "bg-emerald-500" : "bg-line"}`}
            />
          )}
          <span
            className={`relative z-10 flex h-8 w-8 items-center justify-center rounded-full border-2 text-small font-bold ${
              step.state === "done"
                ? "border-emerald-500 bg-emerald-500 text-white"
                : step.state === "current"
                  ? "border-accent bg-white text-accent ring-4 ring-[#dcebf6]"
                  : "border-line bg-white text-muted"
            }`}
          >
            {step.state === "done" ? "✓" : index + 1}
          </span>
          <span
            className={`mt-2 text-small ${step.state === "todo" ? "text-muted" : "font-bold"}`}
          >
            {step.label}
          </span>
          <span
            className={`mt-0.5 text-caption tabular-nums ${step.state === "current" ? "font-bold text-accent" : "text-muted"}`}
          >
            {step.note || " "}
          </span>
        </li>
      ))}
    </ol>
  );
}

export function FilingDetailClient({ view }: { view: FilingView }) {
  const [tab, setTab] = useState<TabKey>("basic");
  const [mode, setMode] = useState<Mode | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [files, setFiles] = useState<Partial<Record<AttachKey, File>>>({});
  const inputRefs = useRef<Partial<Record<AttachKey, HTMLInputElement | null>>>(
    {},
  );
  const requiredReady = Boolean(files.filing && files.disclosure);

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

  function chooseFile(key: AttachKey, selected: File | undefined) {
    setError(null);
    const clear = () => {
      setFiles((current) => ({ ...current, [key]: undefined }));
      const input = inputRefs.current[key];
      if (input) input.value = "";
    };
    if (!selected) return clear();
    const others = ATTACHMENTS.filter((item) => item.key !== key).reduce(
      (sum, item) => sum + (files[item.key]?.size ?? 0),
      0,
    );
    const invalid = !selected.name.toLowerCase().endsWith(".pdf")
      ? "PDF 파일만 첨부할 수 있습니다."
      : selected.size > PDF_MAX_BYTES
        ? "20MB 이하로 첨부해 주세요."
        : others + selected.size > ATTACHMENT_TOTAL_MAX_BYTES
          ? "첨부 파일 합계는 10MB 이하로 올려 주세요."
          : null;
    if (invalid) {
      setMessage(invalid);
      return clear();
    }
    setMessage(null);
    setFiles((current) => ({ ...current, [key]: selected }));
  }

  function submit() {
    if (!mode || mode === "opinion") return;
    setError(null);
    startTransition(async () => {
      const formData = new FormData();
      for (const item of ATTACHMENTS) {
        const file = files[item.key];
        if (file) formData.set(item.key, file);
      }
      const result = await submitFilingAction(view.productNo, formData);
      if (result.ok) {
        setFiles({});
        setMessage(SUBMIT_COPY.success);
        setMode(null);
      } else {
        setError(result.message);
      }
    });
  }

  const tabs: Array<{ key: TabKey; label: string }> = [
    { key: "basic", label: "기본 정보" },
    { key: "filing", label: "신고서 정보" },
    { key: "review", label: "신고 제출 상태" },
    { key: "effect", label: "효력 정보" },
    { key: "docs", label: "첨부 서류" },
    { key: "history", label: "처리 이력" },
  ];

  const docList = (
    <ul className="flex flex-col gap-1.5">
      {view.docs.map((doc) => (
        <li
          key={doc.name}
          className="flex items-center gap-2.5 rounded-lg border border-line px-3 py-2.5 text-small"
        >
          <FileTextIcon className="h-4 w-4 shrink-0 text-accent" />
          <span className="flex min-w-0 flex-1 items-center gap-3 font-medium">
            <AttachedFile name={doc.name} url={doc.url} />
          </span>
          <span className="shrink-0 text-caption tabular-nums text-muted">
            {doc.size}
          </span>
        </li>
      ))}
    </ul>
  );

  const totalSize = ATTACHMENTS.reduce(
    (sum, item) => sum + (files[item.key]?.size ?? 0),
    0,
  );
  const attachPicker = view.canSubmit && (
    <div className="mb-3 rounded-xl border border-dashed border-line bg-[#f9fbfe] px-4 py-3">
      <ul className="flex flex-col gap-2">
        {ATTACHMENTS.map((item) => {
          const file = files[item.key];
          return (
            <li
              key={item.key}
              className="flex flex-wrap items-center gap-3 text-small"
            >
              <FileTextIcon className="h-[18px] w-[18px] shrink-0 text-accent" />
              <span className="w-[110px] shrink-0 font-bold">
                {item.label}
                <span
                  className={`ml-1.5 text-caption font-normal ${item.required ? "text-up" : "text-muted"}`}
                >
                  {item.required ? "필수" : "선택"}
                </span>
              </span>
              <span className="min-w-0 flex-1">
                {file ? (
                  <>
                    <span className="truncate font-medium">{file.name}</span>
                    <span className="ml-2 tabular-nums text-muted">
                      {formatFileSize(String(file.size))}
                    </span>
                  </>
                ) : (
                  <span className="text-muted">선택된 파일이 없습니다</span>
                )}
              </span>
              <input
                ref={(node) => {
                  inputRefs.current[item.key] = node;
                }}
                type="file"
                accept="application/pdf,.pdf"
                onChange={(event) =>
                  chooseFile(item.key, event.target.files?.[0])
                }
                className="sr-only"
              />
              <button
                type="button"
                onClick={() => inputRefs.current[item.key]?.click()}
                className="h-9 rounded-lg border border-line bg-white px-3 text-small font-bold text-foreground/80 transition hover:border-accent hover:text-accent"
              >
                {file ? "파일 바꾸기" : "파일 선택"}
              </button>
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-caption text-muted">
        PDF만 가능하며 전체 합계 10MB 이하입니다. 현재{" "}
        {formatFileSize(String(totalSize))}. 증권신고서와 투자설명서를 선택한 뒤
        증권 신고 제출을 눌러 주세요.
      </p>
    </div>
  );

  const progressPanel = (
    <section aria-label="신고 제출 상태" className={panel}>
      <h3 className="text-lead font-bold">신고 제출 상태</h3>
      <div className="mt-4">
        <Stepper steps={view.steps} />
      </div>
      <div className="mt-4 rounded-lg bg-[#f4f6fa] px-3 py-1">
        <InfoRows rows={view.progressRows} labelWidth={110} />
      </div>
    </section>
  );

  const panels: Record<TabKey, ReactNode> = {
    basic: (
      <div className="grid items-start gap-4 xl:grid-cols-[1fr_1fr_1fr]">
        <section aria-label="기본 정보" className={panel}>
          <h3 className="text-lead font-bold">기본 정보</h3>
          <div className="mt-3">
            <InfoRows rows={view.basic} />
          </div>
        </section>
        {progressPanel}
        <section aria-label="첨부 서류" className={panel}>
          <h3 className="text-lead font-bold">
            첨부 서류{" "}
            <span className="text-small font-normal text-muted">
              (총 {view.docs.length}건)
            </span>
          </h3>
          <div className="mt-3">
            {attachPicker}
            {view.docs.length > 0 ? (
              docList
            ) : (
              <p className="py-6 text-center text-small text-muted">
                첨부된 서류가 없습니다.
              </p>
            )}
          </div>
        </section>
      </div>
    ),
    filing: (
      <section aria-label="신고서 정보" className={`${panel} max-w-[820px]`}>
        <h3 className="text-lead font-bold">신고서 정보</h3>
        <div className="mt-3">
          <InfoRows rows={view.filingRows} labelWidth={140} />
        </div>
      </section>
    ),
    review: <div className="max-w-[820px]">{progressPanel}</div>,
    effect: (
      <section aria-label="효력 정보" className={`${panel} max-w-[820px]`}>
        <h3 className="text-lead font-bold">효력 정보</h3>
        <div className="mt-3">
          <InfoRows rows={view.effectRows} labelWidth={140} />
        </div>
      </section>
    ),
    docs: (
      <section aria-label="첨부 서류" className={`${panel} max-w-[720px]`}>
        <h3 className="text-lead font-bold">
          첨부 서류{" "}
          <span className="text-small font-normal text-muted">
            (총 {view.docs.length}건)
          </span>
        </h3>
        <div className="mt-3">
          {attachPicker}
          {view.docs.length > 0 ? (
            docList
          ) : (
            <p className="py-6 text-center text-small text-muted">
              첨부된 서류가 없습니다.
            </p>
          )}
        </div>
        <p className="mt-3 text-small text-muted">
          파일 저장소 연동 전이라 열기 링크는 올린 직후 이 브라우저 탭에서만
          열립니다.
        </p>
      </section>
    ),
    history:
      view.history.length === 0 ? (
        <Empty>처리 이력이 없습니다.</Empty>
      ) : (
        <ol
          className={`${panel} relative flex max-w-[720px] flex-col gap-4 before:absolute before:bottom-6 before:left-[25px] before:top-6 before:w-px before:bg-line`}
        >
          {[...view.history].reverse().map((entry, index) => (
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
      ),
  };

  const primaryDisabledReason = !view.canSubmit
    ? "이미 신고 승인이 완료되었습니다."
    : !requiredReady
      ? "첨부 서류에서 증권신고서와 투자설명서 PDF를 먼저 선택해 주세요."
      : undefined;

  return (
    <section
      aria-label={`${view.title} 증권신고 상세`}
      className="rounded-2xl border border-line bg-white px-6 py-5 shadow-card"
    >
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-baseline gap-3">
          <h2 className="text-title-lg font-bold">증권신고 상세</h2>
          <span className="text-small tabular-nums text-muted">
            ({view.productNo})
          </span>
          <FilingStatusText label={view.progress} />
          <FilingStatusText label={view.effect} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled
            title="시연 데이터라 내려받을 파일이 없습니다."
            className={`${buttonBase} border border-line bg-white text-foreground/85`}
          >
            <DownloadIcon className="h-4 w-4" />
            신고서 다운로드
          </button>
          <button
            type="button"
            onClick={() => open("opinion")}
            className={`${buttonBase} border border-line bg-white text-foreground/85 hover:border-accent hover:text-accent`}
          >
            심사 의견 조회
          </button>
          <button
            type="button"
            disabled={!view.canSubmit || !requiredReady}
            title={primaryDisabledReason}
            onClick={() => open("submit")}
            className={`${buttonBase} bg-accent text-white shadow-[0_4px_12px_rgb(36_130_197/0.25)] hover:brightness-95`}
          >
            <CheckIcon className="h-4 w-4" />
            증권 신고 제출
          </button>
        </div>
      </header>

      <div
        role="tablist"
        aria-label="증권신고 상세 구분"
        className="mt-5 flex flex-wrap gap-1 border-b border-line"
      >
        {tabs.map((item) => {
          const selected = item.key === tab;
          return (
            <button
              key={item.key}
              id={`filing-tab-${item.key}`}
              role="tab"
              type="button"
              aria-selected={selected}
              aria-controls="filing-tabpanel"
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
        id="filing-tabpanel"
        role="tabpanel"
        aria-labelledby={`filing-tab-${tab}`}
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
            aria-labelledby="filing-dialog-title"
            onClick={(event) => event.stopPropagation()}
            className="max-h-[92vh] w-full max-w-[500px] overflow-y-auto rounded-2xl bg-white px-6 py-6 shadow-lift"
          >
            <h2 id="filing-dialog-title" className="text-title font-bold">
              {mode === "opinion" ? "심사 의견 조회" : SUBMIT_COPY.title}
            </h2>
            <p className="mt-1 text-small text-muted">
              {view.productNo} · {view.title}
            </p>

            {mode === "opinion" &&
              (view.opinions.length === 0 ? (
                <p className="mt-4 rounded-xl bg-[#f4f6fa] px-4 py-6 text-center text-small text-muted">
                  등록된 심사 의견이 없습니다.
                </p>
              ) : (
                <ul className="mt-4 flex flex-col gap-2">
                  {view.opinions.map((opinion, index) => (
                    <li
                      key={`${opinion.at}-${index}`}
                      className="rounded-xl border border-line px-4 py-3 text-small"
                    >
                      <p className="font-medium">{opinion.text}</p>
                      <p className="mt-1 text-caption text-muted">
                        {opinion.actor} · {formatKstDateTime(opinion.at)}
                      </p>
                    </li>
                  ))}
                </ul>
              ))}
            {mode === "submit" && (
              <p className="mt-4 rounded-xl bg-brand-soft px-4 py-3 text-small">
                {SUBMIT_COPY.body}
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
                {mode === "opinion" ? "닫기" : "취소"}
              </button>
              {mode !== "opinion" && (
                <button
                  type="button"
                  onClick={submit}
                  disabled={pending}
                  className="h-11 flex-1 rounded-xl bg-accent text-body font-bold text-white transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {pending ? "처리 중…" : SUBMIT_COPY.confirm}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
