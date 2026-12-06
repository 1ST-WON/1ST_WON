import { useContext, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@/shared/lib/zodResolver";
import { issuerApi } from "@/shared/api/browser-auth";
import {
  CompanyContext,
  useCompanyNotFound,
  type Company,
} from "@/features/company/hooks/useCompany";
import {
  isSameIssuerSession,
  rememberIssuerSession,
} from "@/shared/api/sessionGuard";
import { unwrap, useIdempotencyKey } from "@/features/projects/api";
import { Card, ErrorNote } from "@/features/projects/components/ui";
import type { paths } from "@/shared/api/schema";

const registration = z.object({
  name: z.string().trim().min(1, "기업명을 입력해 주세요.").max(100),
  businessNumber: z
    .string()
    .regex(/^\d{10}$/, "사업자등록번호 10자리를 입력해 주세요."),
});
type DocumentType =
  paths["/api/v1/companies/{companyId}/documents"]["post"]["requestBody"]["content"]["multipart/form-data"]["documentType"];
const documentTypes: Record<DocumentType, string> = {
  BUSINESS_REGISTRATION: "사업자등록증",
  CORPORATE_REGISTRY: "법인등기부",
  FINANCIAL_STATEMENT: "재무제표",
  OTHER: "기타",
};

export function CompanyWorkspace() {
  const { companies, selected, select, staleNotice } =
    useContext(CompanyContext);
  const navigate = useNavigate();
  const client = useQueryClient();
  const key = useIdempotencyKey();
  const form = useForm({ resolver: zodResolver(registration) });
  const register = useMutation({
    mutationFn: (body: z.infer<typeof registration>) =>
      unwrap(
        issuerApi.POST("/api/v1/companies", {
          body,
          params: { header: { "Idempotency-Key": key.current() } },
        }),
      ),
    onMutate: rememberIssuerSession,
    onSuccess: async (data, _body, started) => {
      key.renew();
      if (!isSameIssuerSession(started)) return;
      await client.invalidateQueries({ queryKey: ["companies"] });
      if (!isSameIssuerSession(started)) return;
      select(data.companyId);
      form.reset();
    },
  });
  return (
    <>
      <div className="pg-title">
        <h1>소속 기업</h1>
      </div>
      {staleNotice && (
        <p role="alert">
          선택했던 기업에 더 이상 접근할 수 없어요. 기업을 다시 선택해 주세요.
        </p>
      )}
      <div className="pg-row">
        {companies.map((company) => (
          <button
            className="pg-btn"
            key={company.companyId}
            onClick={() => {
              select(company.companyId);
              navigate("/");
            }}
          >
            {company.name} 선택
          </button>
        ))}
      </div>
      {selected && (
        <CompanyStatus key={selected.companyId} company={selected} />
      )}
      <Card title="기업 등록">
        <form onSubmit={form.handleSubmit((values) => register.mutate(values))}>
          <div className="pg-form-grid">
            <label className="pg-field">
              기업명
              <input
                className="pg-input"
                required
                maxLength={100}
                {...form.register("name")}
              />
            </label>
            <label className="pg-field">
              사업자등록번호
              <input
                className="pg-input"
                required
                pattern="[0-9]{10}"
                placeholder="숫자 10자리"
                {...form.register("businessNumber")}
              />
            </label>
          </div>
          {Object.entries(form.formState.errors).map(([field, error]) => (
            <p key={field} role="alert">
              {error.message}
            </p>
          ))}
          <button className="pg-btn primary" disabled={register.isPending}>
            기업 등록
          </button>
          {register.error && <ErrorNote error={register.error} />}
        </form>
      </Card>
    </>
  );
}

function CompanyStatus({ company }: { company: Company }) {
  const client = useQueryClient();
  const path = { companyId: company.companyId };
  const query = useQuery({
    queryKey: ["registration", company.companyId],
    queryFn: () =>
      unwrap(
        issuerApi.GET("/api/v1/companies/{companyId}/registration", {
          params: { path },
        }),
      ),
  });
  const [type, setType] = useState<DocumentType>("BUSINESS_REGISTRATION");
  const [file, setFile] = useState<File>();
  const uploadKey = useIdempotencyKey();
  const retryKey = useIdempotencyKey();
  const upload = useMutation({
    mutationFn: (document: File) => {
      const form = new FormData();
      form.append("file", document);
      form.append("documentType", type);
      return unwrap(
        issuerApi.POST("/api/v1/companies/{companyId}/documents", {
          params: { path, header: { "Idempotency-Key": uploadKey.current() } },
          body: { file: "", documentType: type },
          bodySerializer: () => form,
        }),
      );
    },
    onMutate: rememberIssuerSession,
    onSuccess: (_data, _document, started) => {
      uploadKey.renew();
      if (isSameIssuerSession(started)) setFile(undefined);
    },
  });
  const retry = useMutation({
    mutationFn: () =>
      unwrap(
        issuerApi.POST("/api/v1/companies/{companyId}/registration-requests", {
          params: { path, header: { "Idempotency-Key": retryKey.current() } },
        }),
      ),
    onMutate: rememberIssuerSession,
    onSuccess: async (_data, _input, started) => {
      retryKey.renew();
      if (!isSameIssuerSession(started)) return;
      await Promise.all([
        query.refetch(),
        client.invalidateQueries({ queryKey: ["companies"] }),
      ]);
    },
  });
  useCompanyNotFound(company.companyId, query.error, upload.error, retry.error);
  return (
    <Card title={company.name + " 승인 상태"}>
      {query.data && (
        <p>
          {
            { APPROVED: "승인", PENDING: "승인 대기", REJECTED: "반려" }[
              query.data.status
            ]
          }{" "}
          {query.data.reason}
        </p>
      )}
      <button
        className="pg-btn"
        onClick={() =>
          void Promise.all([
            query.refetch(),
            client.invalidateQueries({ queryKey: ["companies"] }),
          ])
        }
      >
        상태 다시 확인
      </button>
      <h3>기업 증빙</h3>
      <label>
        서류 종류
        <select
          value={type}
          onChange={(e) => setType(e.target.value as DocumentType)}
        >
          {Object.entries(documentTypes).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <input
        aria-label="기업 증빙 파일"
        key={upload.data?.documentId}
        type="file"
        accept=".pdf,.png,.jpg,.jpeg"
        onChange={(e) => setFile(e.target.files?.[0])}
      />
      <button
        className="pg-btn primary"
        disabled={!file || upload.isPending}
        onClick={() => file && upload.mutate(file)}
      >
        증빙 업로드
      </button>
      {upload.data && <p>이번에 올린 파일 · 버전 {upload.data.version}</p>}
      {query.data?.status === "REJECTED" && (
        <button
          className="pg-btn"
          disabled={retry.isPending}
          onClick={() => retry.mutate()}
        >
          승인 재신청
        </button>
      )}
      {retry.data && <p>재신청을 접수했어요.</p>}
      {[query.error, upload.error, retry.error].map(
        (error, i) => error && <ErrorNote key={i} error={error} />,
      )}
    </Card>
  );
}
