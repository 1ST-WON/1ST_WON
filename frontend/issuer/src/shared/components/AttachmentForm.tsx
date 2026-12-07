import { useRef, useState, type DragEvent } from "react";
import {
  ATTACHMENT_ACCEPT,
  attachmentErrorMessage,
  checkAttachment,
  fileSizeLabel,
} from "@/shared/lib/attachment";

type Upload<T extends string> = {
  isPending: boolean;
  error: unknown;
  /** 새 파일을 고르면 이전 실패 문구를 지운다 */
  reset?: () => void;
  mutate: (
    input: { file: File; documentType: T },
    options: { onSuccess: () => void },
  ) => void;
};

// 기업 증빙(게이트)과 사업 서류(개요 탭)가 함께 쓰는 첨부 부품이다. 업로드·목록 조회는 호출한 쪽이 맡는다.
export function AttachmentForm<T extends string>({
  types,
  defaultType,
  upload,
  hint,
}: {
  types: Record<T, string>;
  defaultType: T;
  upload: Upload<T>;
  hint?: string;
}) {
  const [documentType, setDocumentType] = useState<T>(defaultType);
  const [file, setFile] = useState<File | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const choose = (next: File | null) => {
    upload.reset?.();
    setFile(next);
    setProblem(next ? checkAttachment(next) : null);
  };
  const clear = () => {
    choose(null);
    if (input.current) input.current.value = "";
  };
  const drop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    choose(event.dataTransfer.files[0] ?? null);
  };
  const submit = () => {
    if (upload.isPending) return;
    const found = checkAttachment(file);
    setProblem(found);
    if (found || !file) return;
    upload.mutate({ file, documentType }, { onSuccess: clear });
  };

  const shownProblem =
    problem ?? (upload.error ? attachmentErrorMessage(upload.error) : null);
  return (
    <div className="pg-attach">
      <div className="pg-row" style={{ alignItems: "flex-start" }}>
        <select
          className="pg-input"
          style={{ width: 160 }}
          value={documentType}
          onChange={(e) => setDocumentType(e.target.value as T)}
          aria-label="서류 종류"
        >
          {(Object.entries(types) as [T, string][]).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
        <div
          className="pg-input"
          style={{
            flex: 1,
            minWidth: 200,
            borderStyle: "dashed",
            background: dragging ? "#eef5ff" : undefined,
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={drop}
          onClick={() => input.current?.click()}
        >
          <input
            ref={input}
            type="file"
            hidden
            accept={ATTACHMENT_ACCEPT}
            aria-label="첨부 파일"
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => choose(e.target.files?.[0] ?? null)}
          />
          {file ? (
            <span>
              {file.name} · {fileSizeLabel(file.size)}{" "}
              <button
                type="button"
                className="pg-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  clear();
                }}
                aria-label="선택한 파일 지우기"
              >
                지우기
              </button>
            </span>
          ) : (
            <button type="button" className="pg-btn">
              파일 선택 또는 끌어다 놓기
            </button>
          )}
        </div>
        <button
          className="pg-btn primary"
          type="button"
          disabled={upload.isPending}
          onClick={submit}
        >
          {upload.isPending ? "올리는 중…" : "첨부하기"}
        </button>
      </div>
      {shownProblem && (
        <p role="alert" className="pg-err">
          {shownProblem}
        </p>
      )}
      {hint && <p className="pg-hint">{hint}</p>}
    </div>
  );
}
