import { useRef, useState, useTransition } from "react";
import { formatFileSize } from "@/shared/lib/money";
import type { UploadedFileInfo } from "@/shared/lib/upload";
import { Card } from "@/shared/ui/Card";
import { FormField, FormMessage, primaryButtonClass } from "@/shared/ui/form";
import { FileTextIcon } from "@/shared/ui/icons";
import { saveFilingDraftAction, submitFilingAction } from "../actions";

const MEMO_MAX = 500;
const PDF_MAX_BYTES = 20 * 1024 * 1024;

interface FilingDraftFormProps {
  applicationId: string;
  memo: string;
  document?: UploadedFileInfo;
  productReady: boolean;
  correction: boolean;
}

export function FilingDraftForm({
  applicationId,
  memo: initialMemo,
  document,
  productReady,
  correction,
}: FilingDraftFormProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const [memo, setMemo] = useState(initialMemo);
  const [file, setFile] = useState<{ name: string; size: number } | null>(null);
  const [message, setMessage] = useState<{
    tone: "error" | "success";
    text: string;
  } | null>(null);
  const [pending, startTransition] = useTransition();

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

  /** 초안을 저장하고, submit이면 이어서 제출한다. */
  function save(submit: boolean) {
    if (!formRef.current) return;
    setMessage(null);
    const formData = new FormData(formRef.current);
    startTransition(async () => {
      const saved = await saveFilingDraftAction(applicationId, formData);
      if (!saved.ok) return setMessage({ tone: "error", text: saved.message });
      setFile(null);
      if (fileRef.current) fileRef.current.value = "";
      if (!submit)
        return setMessage({ tone: "success", text: "초안을 저장했습니다." });
      const submitted = await submitFilingAction(applicationId);
      setMessage(
        submitted.ok
          ? { tone: "success", text: "증권신고서를 제출했습니다." }
          : { tone: "error", text: submitted.message },
      );
    });
  }

  const hasDocument = Boolean(file || document);

  return (
    <Card title={correction ? "정정 신고서 작성" : "증권신고서 작성"}>
      <form
        ref={formRef}
        onSubmit={(event) => event.preventDefault()}
        className="flex flex-col gap-4"
      >
        <fieldset disabled={pending} className="flex flex-col gap-4">
          <FormField
            id="filing-document"
            label="증권신고서 파일 (PDF, 제출 시 필수)"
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
                      {formatFileSize(String(file.size))} · 저장 전
                    </span>
                  </>
                ) : document ? (
                  <>
                    <span className="block truncate font-bold">
                      {document.name}
                    </span>
                    <span className="tabular-nums text-muted">
                      {formatFileSize(document.sizeBytes)} · 저장됨
                    </span>
                  </>
                ) : (
                  <span className="text-muted">첨부된 파일이 없습니다</span>
                )}
              </span>
              <input
                ref={fileRef}
                id="filing-document"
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

          <FormField id="filing-memo" label="작성 메모">
            <textarea
              id="filing-memo"
              name="memo"
              rows={3}
              maxLength={MEMO_MAX}
              value={memo}
              onChange={(event) => {
                setMessage(null);
                setMemo(event.target.value);
              }}
              placeholder={
                correction ? "정정한 내용을 적어 주세요." : "내부 참고용 메모"
              }
              className="w-full resize-none rounded-xl border border-line bg-[#f4f7fb] px-4 py-3 text-body outline-none transition focus:border-accent focus:bg-white focus:shadow-[0_0_0_3px_rgb(36_130_197/0.12)]"
            />
          </FormField>
        </fieldset>

        {!productReady && (
          <p className="rounded-xl bg-[#fff8e6] px-4 py-2.5 text-small text-[#8a5a00]">
            상품 설정(발행 조건·공동사업 구조·청약한도)을 모두 마쳐야 제출할 수
            있습니다.
          </p>
        )}

        <div className="flex flex-wrap items-center justify-end gap-3 border-t border-line pt-4">
          <div className="mr-auto min-w-0">
            <FormMessage message={message} />
          </div>
          <button
            type="button"
            disabled={pending}
            onClick={() => save(false)}
            className="h-11 rounded-xl border border-line px-5 text-body font-bold text-foreground/80 transition hover:border-accent hover:text-accent disabled:opacity-40"
          >
            초안 저장
          </button>
          <button
            type="button"
            disabled={pending || !productReady || !hasDocument}
            onClick={() => save(true)}
            className={primaryButtonClass}
          >
            {pending
              ? "처리 중…"
              : correction
                ? "정정 신고서 제출"
                : "금융위원회에 제출"}
          </button>
        </div>
      </form>
    </Card>
  );
}
