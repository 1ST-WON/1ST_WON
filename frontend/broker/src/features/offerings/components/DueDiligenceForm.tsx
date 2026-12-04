import { useState, useTransition } from "react";
import { Card } from "@/shared/ui/Card";
import {
  FormField,
  FormMessage,
  inputClass,
  primaryButtonClass,
} from "@/shared/ui/form";
import { recordDueDiligenceAction } from "../actions";
import {
  DUE_DILIGENCE_METHODS,
  DUE_DILIGENCE_METHOD_LABELS,
  DUE_DILIGENCE_RESULT_LABELS,
  type DueDiligenceRecord,
  type DueDiligenceResult,
} from "../types";

const FINDINGS_MAX = 1000;
const RESULTS: DueDiligenceResult[] = ["NO_ISSUE", "ISSUE_FOUND"];

interface DueDiligenceFormProps {
  applicationId: string;
  today: string;
  initial?: DueDiligenceRecord;
  locked: boolean;
}

export function DueDiligenceForm({
  applicationId,
  today,
  initial,
  locked,
}: DueDiligenceFormProps) {
  const [conductedOn, setConductedOn] = useState(initial?.conductedOn ?? "");
  const [method, setMethod] = useState<string>(initial?.method ?? "");
  const [findings, setFindings] = useState(initial?.findings ?? "");
  const [result, setResult] = useState<DueDiligenceResult | "">(
    initial?.result ?? "",
  );
  const [message, setMessage] = useState<{
    tone: "error" | "success";
    text: string;
  } | null>(null);
  const [pending, startTransition] = useTransition();

  const canSave =
    !locked &&
    !pending &&
    conductedOn !== "" &&
    method !== "" &&
    result !== "" &&
    findings.trim() !== "";

  function save() {
    setMessage(null);
    startTransition(async () => {
      const response = await recordDueDiligenceAction(applicationId, {
        conductedOn,
        method,
        findings,
        result,
      });
      setMessage(
        response.ok
          ? { tone: "success", text: "실사 기록을 저장했습니다." }
          : { tone: "error", text: response.message },
      );
    });
  }

  function touch() {
    setMessage(null);
  }

  return (
    <Card title="실사 기록">
      <fieldset disabled={locked || pending} className="flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField id="dd-date" label="실사일 (필수)">
            <input
              id="dd-date"
              type="date"
              max={today}
              value={conductedOn}
              onChange={(event) => {
                touch();
                setConductedOn(event.target.value);
              }}
              className={`${inputClass} tabular-nums`}
            />
          </FormField>
          <FormField id="dd-method" label="실사 방법 (필수)">
            <select
              id="dd-method"
              value={method}
              onChange={(event) => {
                touch();
                setMethod(event.target.value);
              }}
              className={inputClass}
            >
              <option value="" disabled>
                선택하세요
              </option>
              {DUE_DILIGENCE_METHODS.map((value) => (
                <option key={value} value={value}>
                  {DUE_DILIGENCE_METHOD_LABELS[value]}
                </option>
              ))}
            </select>
          </FormField>
        </div>
        <FormField id="dd-findings" label="주요 확인 사항 (필수)">
          <textarea
            id="dd-findings"
            rows={3}
            maxLength={FINDINGS_MAX}
            value={findings}
            onChange={(event) => {
              touch();
              setFindings(event.target.value);
            }}
            placeholder="사업장·생산 설비, 계약서 원본, 재무 자료 대조 결과 등"
            className="w-full resize-none rounded-xl border border-line bg-[#f4f7fb] px-4 py-3 text-body outline-none transition focus:border-accent focus:bg-white focus:shadow-[0_0_0_3px_rgb(36_130_197/0.12)]"
          />
        </FormField>
        <fieldset>
          <legend className="mb-1.5 text-small font-bold">
            실사 결과 (필수)
          </legend>
          <div className="flex gap-2">
            {RESULTS.map((value) => (
              <label key={value} className="flex-1 cursor-pointer">
                <input
                  type="radio"
                  name="dd-result"
                  value={value}
                  checked={result === value}
                  onChange={() => {
                    touch();
                    setResult(value);
                  }}
                  className="peer sr-only"
                />
                <span
                  className={`flex h-10 items-center justify-center rounded-lg border border-line text-small font-bold text-foreground/70 transition peer-focus-visible:outline-2 peer-focus-visible:outline-brand ${
                    value === "NO_ISSUE"
                      ? "peer-checked:border-emerald-500 peer-checked:bg-emerald-50 peer-checked:text-emerald-700"
                      : "peer-checked:border-up peer-checked:bg-[#fdecee] peer-checked:text-up"
                  }`}
                >
                  {DUE_DILIGENCE_RESULT_LABELS[value]}
                </span>
              </label>
            ))}
          </div>
          {result === "ISSUE_FOUND" && (
            <p className="mt-1.5 text-caption text-up">
              문제가 발견되면 공개 조건을 충족하지 않습니다.
            </p>
          )}
        </fieldset>
      </fieldset>

      <div className="mt-5 flex flex-wrap items-center justify-end gap-3 border-t border-line pt-4">
        <div className="mr-auto min-w-0">
          <FormMessage message={message} />
        </div>
        <button
          type="button"
          disabled={!canSave}
          onClick={save}
          className={primaryButtonClass}
        >
          {pending ? "저장 중…" : "실사 기록 저장"}
        </button>
      </div>
    </Card>
  );
}
