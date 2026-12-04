import { useEffect, useState, useTransition, type ReactNode } from "react";
import { CheckIcon, DownloadIcon, EditIcon } from "@/shared/ui/icons";
import {
  completeSigningAction,
  requestChangeAction,
  requestReviewAction,
  updateTermsAction,
} from "../actions";
import { PURPOSE_MAX, type ActionResult, type ContractStatus } from "../types";

type TabKey = "terms" | "docs" | "review" | "changes";
type Mode = "edit" | "review" | "sign" | "change";

const dialogCopy: Record<
  Exclude<Mode, "edit">,
  { title: string; body?: string; confirm: string; success: string }
> = {
  review: {
    title: "기업에 계약서 검토를 요청할까요?",
    body: "계약서 초안을 기업 웹으로 보내고 상태를 기업 검토 중으로 바꿉니다.",
    confirm: "검토 요청",
    success: "기업 검토를 요청했습니다.",
  },
  sign: {
    title: "계약 체결을 완료할까요?",
    body: "체결 후에는 계약서를 고칠 수 없고, 청약 공고 등록 단계로 넘어갑니다.",
    confirm: "계약 체결 완료",
    success: "계약 체결을 완료했습니다. 청약 공고 등록을 진행할 수 있습니다.",
  },
  change: {
    title: "계약 변경을 요청할까요?",
    confirm: "변경 요청",
    success:
      "변경 관리 단계로 전환했습니다. 계약서를 수정한 뒤 다시 체결해 주세요.",
  },
};

const buttonBase =
  "flex h-11 items-center gap-2 rounded-lg px-5 text-body font-bold transition disabled:cursor-not-allowed disabled:opacity-40";

export function ContractDetailShell({
  contractId,
  status,
  companyShare,
  purpose,
  version,
  consentOk,
  left,
  panels,
}: {
  contractId: string;
  status: ContractStatus;
  companyShare: number;
  purpose: string;
  version: number;
  consentOk: boolean;
  left: ReactNode;
  panels: Record<TabKey, ReactNode>;
}) {
  const [tab, setTab] = useState<TabKey>("terms");
  const [mode, setMode] = useState<Mode | null>(null);
  const [shareInput, setShareInput] = useState(String(companyShare));
  const [purposeInput, setPurposeInput] = useState(purpose);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const editable = status !== "CONCLUDED";

  useEffect(() => {
    if (!mode) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMode(null);
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [mode]);

  function open(next: Mode) {
    setShareInput(String(companyShare));
    setPurposeInput(purpose);
    setReason("");
    setError(null);
    setDone(null);
    setMode(next);
  }

  function submit() {
    if (!mode) return;
    setError(null);
    startTransition(async () => {
      let result: ActionResult;
      if (mode === "edit")
        result = await updateTermsAction(
          contractId,
          Number(shareInput),
          purposeInput,
        );
      else if (mode === "review")
        result = await requestReviewAction(contractId);
      else if (mode === "sign")
        result = await completeSigningAction(contractId);
      else result = await requestChangeAction(contractId, reason);
      if (result.ok) {
        setDone(
          mode === "edit" ? "계약서를 수정했습니다." : dialogCopy[mode].success,
        );
        setMode(null);
      } else {
        setError(result.message);
      }
    });
  }

  // 상태마다 다음에 눌러야 할 버튼이 하나로 정해진다.
  const primary: { mode: Exclude<Mode, "edit">; label: string } =
    status === "DRAFT"
      ? { mode: "review", label: "기업 검토 요청" }
      : status === "CONCLUDED"
        ? { mode: "change", label: "계약 변경 요청" }
        : { mode: "sign", label: "계약 체결 완료" };

  const signBlocked = primary.mode === "sign" && !consentOk;

  const tabs: Array<{ key: TabKey; label: string }> = [
    { key: "terms", label: "계약 조건" },
    { key: "docs", label: "계약서" },
    { key: "review", label: "검토 이력" },
    { key: "changes", label: "변경 이력" },
  ];

  return (
    <section
      aria-label="투자계약 상세"
      className="rounded-2xl border border-line bg-white px-6 py-5 shadow-card"
    >
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-title-lg font-bold">투자계약 상세</h2>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!editable}
            title={
              editable
                ? undefined
                : "체결된 계약서는 수정할 수 없습니다. 계약 변경을 요청해 주세요."
            }
            onClick={() => open("edit")}
            className={`${buttonBase} border border-line bg-white text-foreground/85 hover:border-accent hover:text-accent`}
          >
            <EditIcon className="h-4 w-4" />
            계약서 수정
          </button>
          <button
            type="button"
            disabled
            title="시연 데이터라 내려받을 파일이 없습니다."
            className={`${buttonBase} border border-line bg-white text-foreground/85`}
          >
            <DownloadIcon className="h-4 w-4" />
            계약서 다운로드
          </button>
          <button
            type="button"
            disabled={signBlocked}
            title={
              signBlocked
                ? `발행인의 계약서 v${version} 동의가 있어야 체결할 수 있습니다.`
                : undefined
            }
            onClick={() => open(primary.mode)}
            className={`${buttonBase} bg-accent text-white shadow-[0_4px_12px_rgb(36_130_197/0.25)] hover:brightness-95`}
          >
            <CheckIcon className="h-4 w-4" />
            {primary.label}
          </button>
        </div>
      </header>

      <div className="mt-5 grid items-start gap-5 xl:grid-cols-[minmax(320px,0.85fr)_minmax(0,2fr)]">
        {left}
        <div className="min-w-0">
          <div
            role="tablist"
            aria-label="투자계약 상세 구분"
            className="flex flex-wrap gap-1 border-b border-line"
          >
            {tabs.map((item) => {
              const selected = item.key === tab;
              return (
                <button
                  key={item.key}
                  id={`contract-tab-${item.key}`}
                  role="tab"
                  type="button"
                  aria-selected={selected}
                  aria-controls="contract-tabpanel"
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
            id="contract-tabpanel"
            role="tabpanel"
            aria-labelledby={`contract-tab-${tab}`}
            className="mt-4"
          >
            {panels[tab]}
          </div>
        </div>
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
            aria-labelledby="contract-dialog-title"
            onClick={(event) => event.stopPropagation()}
            className="w-full max-w-[480px] rounded-2xl bg-white px-6 py-6 shadow-lift"
          >
            <h2 id="contract-dialog-title" className="text-title font-bold">
              {mode === "edit" ? "계약서 수정" : dialogCopy[mode].title}
            </h2>
            <p className="mt-1 text-small tabular-nums text-muted">
              {contractId}
            </p>

            {mode === "edit" && (
              <div className="mt-4 flex flex-col gap-4">
                {consentOk && (
                  <p className="rounded-lg bg-[#fff6e5] px-3 py-2 text-small text-[#8a5a00]">
                    저장하면 계약서 v{version + 1}이 만들어지고, 현재 발행인
                    동의(v{version})는 효력을 잃습니다. 체결하려면 새 버전에
                    대한 재동의가 필요합니다.
                  </p>
                )}
                <label className="flex items-center gap-3 text-small font-bold">
                  기업 수익배분 비율
                  <input
                    type="number"
                    min={1}
                    max={99}
                    value={shareInput}
                    onChange={(event) => setShareInput(event.target.value)}
                    className="h-10 w-20 rounded-lg border border-line px-3 text-body font-normal tabular-nums outline-none focus:border-accent"
                  />
                  <span className="font-normal text-muted">
                    % (투자자 {Math.max(0, 100 - (Number(shareInput) || 0))}%)
                  </span>
                </label>
                <label className="flex flex-col gap-1.5 text-small font-bold">
                  투자금 사용 목적
                  <textarea
                    value={purposeInput}
                    maxLength={PURPOSE_MAX}
                    onChange={(event) => setPurposeInput(event.target.value)}
                    rows={3}
                    className="resize-none rounded-xl border border-line bg-[#f4f7fb] px-4 py-3 text-body font-normal outline-none transition focus:border-accent focus:bg-white"
                  />
                </label>
                <p className="text-small text-muted">
                  저장하면 계약서 버전이 1 올라가고 수정 이력이 남습니다.
                </p>
              </div>
            )}
            {mode === "change" && (
              <div className="mt-4 flex flex-col gap-1.5">
                <label
                  htmlFor="contract-change-reason"
                  className="text-small font-bold"
                >
                  변경 사유 (필수)
                </label>
                <textarea
                  id="contract-change-reason"
                  value={reason}
                  maxLength={500}
                  onChange={(event) => setReason(event.target.value)}
                  rows={4}
                  placeholder="변경이 필요한 내용을 입력하세요."
                  className="resize-none rounded-xl border border-line bg-[#f4f7fb] px-4 py-3 text-body outline-none transition focus:border-accent focus:bg-white"
                />
              </div>
            )}
            {(mode === "review" || mode === "sign") && (
              <p className="mt-4 rounded-xl bg-brand-soft px-4 py-3 text-small">
                {dialogCopy[mode].body}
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
                disabled={
                  pending || (mode === "change" && reason.trim() === "")
                }
                className="h-11 flex-1 rounded-xl bg-accent text-body font-bold text-white transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {pending
                  ? "처리 중…"
                  : mode === "edit"
                    ? "저장"
                    : dialogCopy[mode].confirm}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
