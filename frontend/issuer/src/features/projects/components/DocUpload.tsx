import { DOC_TYPES, dateTime, type DocType } from "../labels";
import {
  useUploadDocument,
  messageOf,
  type ProjectDocument,
  type UploadedDoc,
} from "../api";
import { AttachmentForm } from "@/shared/components/AttachmentForm";

const DEFAULT_HINT = "심사 신청 후에는 변경할 수 없어요.";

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
  const upload = useUploadDocument(projectId, (doc) => onUploaded?.(doc));
  return (
    <div style={{ marginTop: 14 }}>
      <AttachmentForm
        types={DOC_TYPES}
        defaultType={defaultType}
        upload={upload}
        hint={hint}
      />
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
