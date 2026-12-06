import { useState } from "react";
import { DOC_TYPES, dateTime, type DocType } from "../labels";
import {
  useUploadDocument,
  messageOf,
  type ProjectDocument,
  type UploadedDoc,
} from "../api";
import { ErrorNote } from "./ui";

const MAX_BYTES = 10 * 1024 * 1024;

const DEFAULT_HINT =
  "PDF·JPG·PNG · 10MB 이하 · 심사 신청 후에는 변경할 수 없어요.";

export function DocUpload({
  projectId,
  onUploaded,
  defaultType = "BUSINESS_PLAN",
  hint = DEFAULT_HINT,
}: {
  projectId: string;
  onUploaded?: (doc: UploadedDoc) => void;
  defaultType?: DocType;
  hint?: string;
}) {
  const [documentType, setDocumentType] = useState<DocType>(defaultType);
  const [file, setFile] = useState<File | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const upload = useUploadDocument(projectId, (doc) => {
    onUploaded?.(doc);
    setFile(null);
  });

  const submit = () => {
    setProblem(null);
    if (!file) return setProblem("첨부할 파일을 선택해 주세요.");
    if (file.size > MAX_BYTES)
      return setProblem("파일은 10MB 이하만 올릴 수 있어요.");
    upload.mutate({ file, documentType });
  };

  return (
    <div style={{ marginTop: 14 }}>
      <div className="pg-row" style={{ alignItems: "flex-start" }}>
        <select
          className="pg-input"
          style={{ width: 160 }}
          value={documentType}
          onChange={(e) => setDocumentType(e.target.value as DocType)}
          aria-label="서류 유형"
        >
          {Object.entries(DOC_TYPES).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
        <input
          key={file?.name ?? "empty"}
          className="pg-input"
          style={{ flex: 1, minWidth: 200 }}
          type="file"
          accept=".pdf,.png,.jpg,.jpeg"
          aria-label="첨부 파일"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        />
        <button
          className="pg-btn"
          type="button"
          disabled={upload.isPending}
          onClick={submit}
        >
          {upload.isPending ? "첨부 중…" : "첨부"}
        </button>
      </div>
      {problem && (
        <p role="alert" className="pg-err">
          {problem}
        </p>
      )}
      {upload.isError && <ErrorNote error={upload.error} />}
      <p className="pg-hint">{hint}</p>
    </div>
  );
}

export function DocTable({
  docs,
  freshAfter,
}: {
  docs: UploadedDoc[];
  freshAfter?: string | null;
}) {
  if (!docs.length) return null;
  return (
    <table className="pg-table">
      <caption>이번에 올린 파일</caption>
      <thead>
        <tr>
          <th>유형</th>
          <th>파일명</th>
          <th className="num">크기</th>
          {freshAfter !== undefined && <th>구분</th>}
        </tr>
      </thead>
      <tbody>
        {docs.map((doc) => (
          <tr key={doc.documentId}>
            <td>
              {DOC_TYPES[doc.documentType as DocType] ?? doc.documentType}
            </td>
            <td>{doc.fileName}</td>
            <td className="num">{(doc.size / 1024).toFixed(1)} KB</td>
            {freshAfter !== undefined && (
              <td>
                {freshAfter === null ||
                Date.parse(doc.uploadedAt) > Date.parse(freshAfter) ? (
                  <span className="pg-badge blue">새로 첨부</span>
                ) : (
                  <span className="pg-badge">기존</span>
                )}
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// 서버에 저장된 증빙 목록이다. 원본 파일명은 서버가 저장하지 않아 종류와 버전으로 구분한다.
export function ProjectDocTable({ docs }: { docs: ProjectDocument[] }) {
  return (
    <table className="pg-table">
      <thead>
        <tr>
          <th>유형</th>
          <th className="num">버전</th>
          <th>올린 일시</th>
        </tr>
      </thead>
      <tbody>
        {docs.map((doc) => (
          <tr key={doc.documentId}>
            <td>{DOC_TYPES[doc.documentType]}</td>
            <td className="num">v{doc.version}</td>
            <td>{dateTime(doc.uploadedAt)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export { messageOf };
