import { useEffect, useState, useTransition } from "react";
import { formatKstDateTime } from "@/shared/lib/datetime";
import { Card } from "@/shared/ui/Card";
import { AlertCircleIcon } from "@/shared/ui/icons";
import { saveChecklistAction } from "../actions";
import {
  CHECKLIST_OPINION_MAX,
  IP_APPROVAL_ITEM_ID,
  isChecklistItemComplete,
} from "../checklist";
import {
  CHECKLIST_RESULT_LABELS,
  type ChecklistEntryInput,
  type ChecklistItem,
  type ChecklistResult,
} from "../types";

interface ChecklistFormProps {
  applicationId: string;
  items: ChecklistItem[];
  editable: boolean;
  ipApproved: boolean;
}

type Draft = Pick<ChecklistEntryInput, "result" | "opinion">;

const RESULTS: ChecklistResult[] = ["MET", "NOT_MET"];

const resultStyles: Record<ChecklistResult, string> = {
  MET: "peer-checked:border-emerald-500 peer-checked:bg-emerald-50 peer-checked:text-emerald-700",
  NOT_MET:
    "peer-checked:border-up peer-checked:bg-[#fdecee] peer-checked:text-up",
};

function draftsOf(items: ChecklistItem[]): Record<string, Draft> {
  return Object.fromEntries(
    items.map((item) => [
      item.id,
      { result: item.result, opinion: item.opinion },
    ]),
  );
}

function groupByCategory(
  items: ChecklistItem[],
): Array<[string, ChecklistItem[]]> {
  const groups = new Map<string, ChecklistItem[]>();
  for (const item of items)
    groups.set(item.category, [...(groups.get(item.category) ?? []), item]);
  return [...groups.entries()];
}

export function ChecklistForm({
  applicationId,
  items,
  editable,
  ipApproved,
}: ChecklistFormProps) {
  const [drafts, setDrafts] = useState(() => draftsOf(items));
  const [showErrors, setShowErrors] = useState(false);
  const [message, setMessage] = useState<{
    tone: "error" | "success";
    text: string;
  } | null>(null);
  const [pending, startTransition] = useTransition();
  // 분류별로 한 번에 하나씩 보여 준다. 입력값(drafts)은 분류를 넘겨도 그대로 유지된다.
  const groups = groupByCategory(items);
  const [step, setStep] = useState(0);

  const changedItems = items.filter((item) => {
    const draft = drafts[item.id];
    return (
      draft.result !== item.result || draft.opinion.trim() !== item.opinion
    );
  });
  const dirty = changedItems.length > 0;
  const missingOpinionIds = new Set(
    items
      .filter(
        (item) =>
          drafts[item.id].result !== null &&
          drafts[item.id].opinion.trim() === "",
      )
      .map((item) => item.id),
  );

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function update(itemId: string, patch: Partial<Draft>) {
    setMessage(null);
    setDrafts((current) => ({
      ...current,
      [itemId]: { ...current[itemId], ...patch },
    }));
  }

  function save() {
    setMessage(null);
    if (missingOpinionIds.size > 0) {
      setShowErrors(true);
      // 의견이 빠진 항목이 있는 첫 분류로 이동해 바로 고칠 수 있게 한다.
      const firstMissing = groups.findIndex(([, groupItems]) =>
        groupItems.some((item) => missingOpinionIds.has(item.id)),
      );
      if (firstMissing >= 0) setStep(firstMissing);
      setMessage({
        tone: "error",
        text: "충족 여부를 고른 항목에는 판단 의견을 함께 입력해 주세요.",
      });
      return;
    }
    const entries: ChecklistEntryInput[] = changedItems.map((item) => ({
      itemId: item.id,
      result: drafts[item.id].result,
      opinion: drafts[item.id].opinion,
    }));
    startTransition(async () => {
      const result = await saveChecklistAction(applicationId, entries);
      if (result.ok) {
        setShowErrors(false);
        setMessage({
          tone: "success",
          text: `${entries.length}개 항목을 저장했습니다.`,
        });
      } else {
        setMessage({ tone: "error", text: result.message });
      }
    });
  }

  return (
    <Card
      title="심사 항목"
      action={
        !editable && (
          <span className="text-small text-muted">
            현재 신청 상태에서는 수정할 수 없습니다
          </span>
        )
      }
    >
      <div
        role="tablist"
        aria-label="심사 항목 분류"
        className="mb-5 grid grid-cols-2 gap-2 lg:grid-cols-4"
      >
        {groups.map(([category, groupItems], index) => {
          const doneCount = groupItems.filter((item) =>
            isChecklistItemComplete(drafts[item.id]),
          ).length;
          const allDone = doneCount === groupItems.length;
          const needsOpinion =
            showErrors &&
            groupItems.some((item) => missingOpinionIds.has(item.id));
          const selected = index === step;
          return (
            <button
              key={category}
              role="tab"
              type="button"
              aria-selected={selected}
              onClick={() => setStep(index)}
              className={`flex flex-col items-start gap-1 rounded-xl border px-3.5 py-2.5 text-left transition ${
                selected
                  ? "border-accent bg-[#e6f1f8]"
                  : "border-line bg-white hover:border-accent/50 hover:bg-[#f7f9fd]"
              }`}
            >
              <span
                className={`flex items-center gap-2 text-small font-bold ${selected ? "text-accent" : ""}`}
              >
                <span
                  aria-hidden="true"
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] text-white ${
                    allDone
                      ? "bg-emerald-500"
                      : needsOpinion
                        ? "bg-up"
                        : selected
                          ? "bg-accent"
                          : "bg-[#b8c2d3]"
                  }`}
                >
                  {allDone ? "✓" : index + 1}
                </span>
                {category}
              </span>
              <span
                className={`text-caption tabular-nums ${needsOpinion ? "font-bold text-up" : "text-muted"}`}
              >
                {doneCount} / {groupItems.length} 입력
                {needsOpinion ? " · 의견 필요" : ""}
              </span>
            </button>
          );
        })}
      </div>

      <div className="flex flex-col gap-6">
        {groups
          .filter((_, index) => index === step)
          .map(([category, groupItems]) => (
            <section key={category} aria-labelledby={`category-${category}`}>
              <h3
                id={`category-${category}`}
                className="mb-2 text-small font-bold text-accent"
              >
                {category}
              </h3>
              <ul className="flex flex-col gap-3">
                {groupItems.map((item) => {
                  const draft = drafts[item.id];
                  const lockedMet =
                    item.id === IP_APPROVAL_ITEM_ID && !ipApproved;
                  const complete = isChecklistItemComplete(draft);
                  const opinionError =
                    showErrors && missingOpinionIds.has(item.id);
                  const opinionId = `opinion-${item.id}`;
                  return (
                    <li
                      key={item.id}
                      className="rounded-xl border border-line px-4 py-4"
                    >
                      <fieldset
                        disabled={!editable || pending}
                        className="flex flex-col gap-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <legend className="text-body font-bold">
                              {item.label}
                            </legend>
                            <p className="mt-0.5 text-small text-muted">
                              {item.guide}
                            </p>
                          </div>
                          <span
                            className={`shrink-0 rounded-full px-2.5 py-0.5 text-caption font-bold ${
                              complete
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-[#eef1f5] text-foreground/60"
                            }`}
                          >
                            {complete ? "입력 완료" : "미입력"}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {RESULTS.map((result) => {
                            const disabled = result === "MET" && lockedMet;
                            return (
                              <label
                                key={result}
                                className={
                                  disabled
                                    ? "cursor-not-allowed"
                                    : "cursor-pointer"
                                }
                              >
                                <input
                                  type="radio"
                                  name={`result-${item.id}`}
                                  value={result}
                                  checked={draft.result === result}
                                  disabled={disabled}
                                  onChange={() => update(item.id, { result })}
                                  className="peer sr-only"
                                />
                                <span
                                  className={`flex h-9 min-w-[88px] items-center justify-center rounded-lg border border-line px-4 text-small font-bold text-foreground/70 transition peer-focus-visible:outline-2 peer-focus-visible:outline-brand peer-disabled:opacity-40 ${resultStyles[result]}`}
                                >
                                  {CHECKLIST_RESULT_LABELS[result]}
                                </span>
                              </label>
                            );
                          })}
                          {editable && draft.result !== null && (
                            <button
                              type="button"
                              onClick={() => update(item.id, { result: null })}
                              className="h-9 rounded-lg px-2 text-small text-muted transition hover:text-accent"
                            >
                              선택 해제
                            </button>
                          )}
                        </div>

                        {lockedMet && (
                          <p className="flex items-start gap-1.5 text-small text-up">
                            <AlertCircleIcon className="mt-0.5 h-4 w-4 shrink-0" />
                            IP 가치평가가 승인되지 않아 &lsquo;충족&rsquo;으로
                            입력할 수 없습니다.
                          </p>
                        )}

                        <div>
                          <label htmlFor={opinionId} className="sr-only">
                            {item.label} 의견
                          </label>
                          <textarea
                            id={opinionId}
                            value={draft.opinion}
                            maxLength={CHECKLIST_OPINION_MAX}
                            rows={2}
                            readOnly={!editable}
                            aria-invalid={opinionError || undefined}
                            aria-describedby={
                              opinionError ? `${opinionId}-error` : undefined
                            }
                            onChange={(event) =>
                              update(item.id, { opinion: event.target.value })
                            }
                            placeholder="판단 근거와 의견을 입력하세요."
                            className={`w-full resize-none rounded-xl border bg-[#f4f7fb] px-4 py-2.5 text-body outline-none transition focus:bg-white focus:shadow-[0_0_0_3px_rgb(36_130_197/0.12)] ${
                              opinionError
                                ? "border-up focus:border-up"
                                : "border-line focus:border-accent"
                            }`}
                          />
                          <div className="mt-1 flex justify-between gap-3 text-caption text-muted">
                            {opinionError ? (
                              <span
                                id={`${opinionId}-error`}
                                className="font-medium text-up"
                              >
                                의견을 입력해 주세요.
                              </span>
                            ) : item.updatedBy && item.updatedAt ? (
                              <span className="tabular-nums">
                                최종 입력 {item.updatedBy} ·{" "}
                                {formatKstDateTime(item.updatedAt)}
                              </span>
                            ) : (
                              <span />
                            )}
                            <span className="tabular-nums">
                              {draft.opinion.length} / {CHECKLIST_OPINION_MAX}
                            </span>
                          </div>
                        </div>
                      </fieldset>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
      </div>

      <div className="mt-5 flex items-center justify-between gap-3">
        <button
          type="button"
          disabled={step === 0}
          onClick={() => setStep(step - 1)}
          className="h-10 rounded-lg border border-line px-4 text-small font-bold text-foreground/80 transition hover:border-accent hover:text-accent disabled:cursor-not-allowed disabled:opacity-40"
        >
          ← {groups[step - 1]?.[0] ?? "이전"}
        </button>
        <span className="text-small tabular-nums text-muted">
          {step + 1} / {groups.length}
        </span>
        <button
          type="button"
          disabled={step === groups.length - 1}
          onClick={() => setStep(step + 1)}
          className="h-10 rounded-lg border border-line px-4 text-small font-bold text-foreground/80 transition hover:border-accent hover:text-accent disabled:cursor-not-allowed disabled:opacity-40"
        >
          {groups[step + 1]?.[0] ?? "다음"} →
        </button>
      </div>

      {editable && (
        <div className="sticky bottom-0 -mx-6 -mb-5 mt-5 flex flex-wrap items-center gap-3 rounded-b-2xl border-t border-line bg-white/95 px-6 py-4 backdrop-blur">
          {message ? (
            <p
              role={message.tone === "error" ? "alert" : "status"}
              className={`flex-1 text-small font-medium ${message.tone === "error" ? "text-up" : "text-emerald-700"}`}
            >
              {message.text}
            </p>
          ) : (
            <p className="flex-1 text-small text-muted">
              {dirty ? (
                <>
                  저장하지 않은 변경{" "}
                  <span className="font-bold text-accent tabular-nums">
                    {changedItems.length}
                  </span>
                  개
                </>
              ) : (
                "변경 사항이 없습니다."
              )}
            </p>
          )}
          <button
            type="button"
            disabled={!dirty || pending}
            onClick={() => {
              setDrafts(draftsOf(items));
              setShowErrors(false);
              setMessage(null);
            }}
            className="h-11 rounded-xl border border-line px-5 text-body font-bold text-foreground/80 transition hover:border-accent hover:text-accent disabled:opacity-40"
          >
            되돌리기
          </button>
          <button
            type="button"
            disabled={!dirty || pending}
            onClick={save}
            className="h-11 rounded-xl bg-accent px-6 text-body font-bold text-white shadow-[0_4px_12px_rgb(36_130_197/0.25)] transition hover:brightness-95 disabled:cursor-not-allowed disabled:bg-[#c9d6ea] disabled:shadow-none"
          >
            {pending ? "저장 중…" : "저장"}
          </button>
        </div>
      )}
    </Card>
  );
}
