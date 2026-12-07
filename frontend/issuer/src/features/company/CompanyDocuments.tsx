import { AttachmentForm } from "@/shared/components/AttachmentForm";
import { ErrorNote } from "@/features/projects/components/ui";
import { useCompanyNotFound } from "./hooks/useCompany";
import { dateTime } from "@/features/projects/labels";
import {
  COMPANY_DOCUMENT_TYPES,
  type CompanyDocumentType,
  useCompanyDocuments,
  useUploadCompanyDocument,
} from "./hooks/useCompanyDocuments";

// 기업 증빙 첨부와 올린 서류 목록이다. 목록은 서버에서 읽어 새로고침 뒤에도 남는다.
export function CompanyDocuments({ companyId }: { companyId: string }) {
  const documents = useCompanyDocuments(companyId);
  const upload = useUploadCompanyDocument(companyId);
  useCompanyNotFound(companyId, documents.error, upload.error);
  return (
    <section aria-label="증빙 서류">
      <h3>증빙 서류</h3>
      <AttachmentForm
        types={COMPANY_DOCUMENT_TYPES}
        defaultType="BUSINESS_REGISTRATION"
        upload={upload}
      />
      {documents.isError ? (
        <ErrorNote error={documents.error} />
      ) : documents.data?.length ? (
        <table className="pg-table">
          <thead>
            <tr>
              <th>종류</th>
              <th className="num">버전</th>
              <th>올린 일시</th>
            </tr>
          </thead>
          <tbody>
            {documents.data.map((doc) => (
              <tr key={doc.documentId}>
                <td>
                  {COMPANY_DOCUMENT_TYPES[
                    doc.documentType as CompanyDocumentType
                  ] ?? doc.documentType}
                </td>
                <td className="num">v{doc.version}</td>
                <td>{dateTime(doc.uploadedAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="pg-hint">
          {documents.isPending
            ? "서류 목록을 불러오고 있어요."
            : "아직 첨부한 서류가 없어요."}
        </p>
      )}
    </section>
  );
}
