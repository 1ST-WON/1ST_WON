import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { issuerApi } from "@/shared/api/browser-auth";
import {
  isSameIssuerSession,
  rememberIssuerSession,
} from "@/shared/api/sessionGuard";
import { unwrap, useIdempotencyKey } from "@/features/projects/api";
import type { paths } from "@/shared/api/schema";

export type CompanyDocumentType =
  paths["/api/v1/companies/{companyId}/documents"]["post"]["requestBody"]["content"]["multipart/form-data"]["documentType"];

export const COMPANY_DOCUMENT_TYPES: Record<CompanyDocumentType, string> = {
  BUSINESS_REGISTRATION: "사업자등록증",
  CORPORATE_REGISTRY: "법인등기부",
  FINANCIAL_STATEMENT: "재무제표",
  OTHER: "기타",
};

export function useCompanyDocuments(companyId: string) {
  return useQuery({
    queryKey: ["company-documents", companyId],
    queryFn: async () =>
      (
        await unwrap(
          issuerApi.GET("/api/v1/companies/{companyId}/documents", {
            params: { path: { companyId } },
          }),
        )
      ).items,
  });
}

export function useUploadCompanyDocument(companyId: string) {
  const client = useQueryClient();
  const key = useIdempotencyKey();
  return useMutation({
    mutationFn: (input: { file: File; documentType: CompanyDocumentType }) => {
      const form = new FormData();
      form.append("file", input.file);
      form.append("documentType", input.documentType);
      return unwrap(
        issuerApi.POST("/api/v1/companies/{companyId}/documents", {
          params: {
            path: { companyId },
            header: { "Idempotency-Key": key.current() },
          },
          body: { file: "", documentType: input.documentType },
          bodySerializer: () => form,
        }),
      );
    },
    onMutate: rememberIssuerSession,
    onSuccess: (_data, _input, started) => {
      key.renew();
      if (!isSameIssuerSession(started)) return;
      void client.invalidateQueries({
        queryKey: ["company-documents", companyId],
      });
    },
  });
}
