import { useRef, useState, useTransition } from "react";
import { formatFileSize } from "@/shared/lib/money";
import type { UploadedFileInfo } from "@/shared/lib/upload";
import { Card } from "@/shared/ui/Card";
import { FormField, FormMessage, primaryButtonClass } from "@/shared/ui/form";
import { FileTextIcon } from "@/shared/ui/icons";
import { registerProspectusAction } from "../actions";

const SUMMARY_MAX = 2000;
const RISK_MIN = 20;
const RISK_MAX = 3000;
const PDF_MAX_BYTES = 20 * 1024 * 1024;

const RISK_TEMPLATE = `이 상품은 예금자보호법에 따라 보호되지 않으며, 투자원금의 전부 또는 일부를 잃을 수 있습니다.
수익은 사업 성과에 따라 달라지며 확정된 수익을 보장하지 않습니다.
투자계약증권은 유통 시장이 제한되어 원하는 시점에 처분하기 어려울 수 있습니다.`;

const textareaClass =
  "w-full resize-y rounded-xl border border-line bg-[#f4f7fb] px-4 py-3 text-body outline-none transition focus:border-accent focus:bg-white focus:shadow-[0_0_0_3px_rgb(36_130_197/0.12)] disabled:opacity-60";

interface ProspectusFormProps {
  applicationId: string;
  initial?: {
    summary: string;
    riskNotice: string;
    document?: UploadedFileInfo;
  };
  defaultSummary: string;
  locked: boolean;
  canRegister: boolean;
}

export function ProspectusForm({
  applicationId,
  initial,
  defaultSummary,
  locked,
  canRegister,
}: ProspectusFormProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const [summary, setSummary] = useState(initial?.summary ?? defaultSummary);
  const [riskNotice, setRiskNotice] = useState(initial?.riskNotice ?? "");
  const [file, setFile] = useState<{ name: string; size: number } | null>(null);
  const [message, setMessage] = useState<{
    tone: "error" | "success";
    text: string;
  } | null>(null);
  const [pending, startTransition] = useTransition();

  const hasDocument = Boolean(file || initial?.document);
  const riskShort = riskNotice.trim().length < RISK_MIN;
  const canSave =
    canRegister &&
    !locked &&
    !pending &&
    summary.trim() !== "" &&
    !riskShort &&
    hasDocument;

  function chooseFile(selected: File | undefined) {
    setMessage(null);
    if (!selected) return setFile(null);
    const invalid = !selected.name.toLowerCase().endsWith(".pdf")
      ? "PDF 파일만 첨부할 수 있습니다."
      : selected.size > PDF_MAX_BYTES
        ? "20MB 이하로 첨부해 주세요."
        : null;
    if (invalid) {
      setMessage({ tone: "error", text: invalid });
      setFile(null);
      if (fileRef.current) fileRef.current.value = "";
      return;
    }
    setFile({ name: selected.name, size: selected.size });
  }

  function register() {
    if (!formRef.current) return;
    setMessage(null);
    const formData = new FormData(formRef.current);
    startTransition(async () => {
      const result = await registerProspectusAction(applicationId, formData);
      if (result.ok) {
        setFile(null);
        if (fileRef.current) fileRef.current.value = "";
        setMessage({
          tone: "success",
          text: "투자설명서를 등록했습니다. MTS 상품 상세에 반영됩니다.",
        });
      } else {
        setMessage({ tone: "error", text: result.message });
      }
    });
  }

  return (
    <Card title={initial ? "투자설명서 수정" : "투자설명서 등록"}>
      <form
        ref={formRef}
        onSubmit={(event) => event.preventDefault()}
        className="flex flex-col gap-4"
      >
        <fieldset disabled={locked || pending} className="flex flex-col gap-4">
          <FormField
            id="prospectus-summary"
            label="상품 상세 (필수)"
            hint="MTS 상품 상세 화면의 사업 소개로 노출됩니다."
          >
            <textarea
              id="prospectus-summary"
              name="summary"
              rows={5}
              maxLength={SUMMARY_MAX}
              value={summary}
              onChange={(event) => {
                setMessage(null);
                setSummary(event.target.value);
              }}
              className={textareaClass}
            />
          </FormField>

          <FormField
            id="prospectus-risk"
            label="투자 위험 고지문 (필수)"
            error={
              riskNotice !== "" && riskShort
                ? `${RISK_MIN}자 이상 입력해 주세요.`
                : null
            }
            hint={
              <span className="flex flex-wrap items-center justify-between gap-2">
                <span>청약 전 화면에 그대로 표시됩니다.</span>
                {riskNotice === "" && !locked && (
                  <button
                    type="button"
                    onClick={() => setRiskNotice(RISK_TEMPLATE)}
                    className="font-bold text-accent underline-offset-4 hover:underline"
                  >
                    기본 문구 넣기
                  </button>
                )}
              </span>
            }
          >
            <textarea
              id="prospectus-risk"
              name="riskNotice"
              rows={5}
              maxLength={RISK_MAX}
              value={riskNotice}
              onChange={(event) => {
                setMessage(null);
                setRiskNotice(event.target.value);
              }}
              className={textareaClass}
            />
          </FormField>

          <FormField
            id="prospectus-document"
            label="투자설명서 파일 (PDF, 필수)"
            hint="PDF, 20MB 이하"
          >
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-dashed border-line bg-[#f9fbfe] px-4 py-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-accent">
                <FileTextIcon className="h-[18px] w-[18px]" />
              </span>
              <span className="min-w-0 flex-1 text-small">
                {file ? (
                  <>
                    <span className="block truncate font-bold">
                      {file.name}
                    </span>
                    <span className="tabular-nums text-muted">
                      {formatFileSize(String(file.size))}
                    </span>
                  </>
                ) : initial?.document ? (
                  <>
                    <span className="block truncate font-bold">
                      {initial.document.name}
                    </span>
                    <span className="text-muted">
                      기존 파일을 그대로 사용합니다
                    </span>
                  </>
                ) : (
                  <span className="text-muted">첨부된 파일이 없습니다</span>
                )}
              </span>
              <input
                ref={fileRef}
                id="prospectus-document"
                name="document"
                type="file"
                accept="application/pdf,.pdf"
                onChange={(event) => chooseFile(event.target.files?.[0])}
                className="sr-only"
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="h-9 rounded-lg border border-line bg-white px-3 text-small font-bold text-foreground/80 transition hover:border-accent hover:text-accent"
              >
                {hasDocument ? "파일 바꾸기" : "파일 선택"}
              </button>
            </div>
          </FormField>
        </fieldset>

        <div className="flex flex-wrap items-center justify-end gap-3 border-t border-line pt-4">
          <div className="mr-auto min-w-0">
            <FormMessage message={message} />
          </div>
          <button
            type="button"
            disabled={!canSave}
            onClick={register}
            className={primaryButtonClass}
          >
            {pending ? "등록 중…" : initial ? "다시 등록" : "투자설명서 등록"}
          </button>
        </div>
      </form>
    </Card>
  );
}
