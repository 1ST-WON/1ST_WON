import { brokerApi } from "@/shared/api/browser-auth";
import { requireData } from "@/shared/api/require-data";
import type { components, paths } from "@/shared/api/schema";

type ApplicationPath = paths["/api/v1/issuance-applications/{id}"];
type ContractsPath = paths["/api/v1/issuance-applications/{id}/contracts"];
export type ApplicationDetail =
  ApplicationPath["get"]["responses"][200]["content"]["application/json"];
export type ContractVersions =
  ContractsPath["get"]["responses"][200]["content"]["application/json"];
export type OfferingInput = components["schemas"]["CreateOfferingRequest"];
export const workflowKey = ["broker-contract-workflow"] as const;

export async function listApplicationsForWorkflow(
  status: "APPROVED" | "CANCELLED",
  page: number,
  signal: AbortSignal,
) {
  return requireData(
    await brokerApi.GET("/api/v1/issuance-applications", {
      signal,
      params: { query: { status, page, size: 20 } },
    }),
  );
}

export async function getApplication(
  id: string,
  includeProject: boolean,
  signal: AbortSignal,
) {
  return requireData(
    await brokerApi.GET("/api/v1/issuance-applications/{id}", {
      signal,
      params: { path: { id }, query: { includeProject } },
    }),
  );
}

export async function getContractVersions(id: string, signal: AbortSignal) {
  return requireData(
    await brokerApi.GET("/api/v1/issuance-applications/{id}/contracts", {
      signal,
      params: { path: { id } },
    }),
  );
}

export async function proposePdfContract(
  id: string,
  uploadKey: string,
  proposalKey: string,
  input: { file: File; version: number },
) {
  const form = new FormData();
  form.append("file", input.file);
  const uploaded = requireData(
    await brokerApi.POST(
      "/api/v1/issuance-applications/{id}/contract-documents",
      {
        params: { path: { id }, header: { "Idempotency-Key": uploadKey } },
        body: { file: input.file.name },
        bodySerializer: () => form,
      },
    ),
  );
  return requireData(
    await brokerApi.POST("/api/v1/issuance-applications/{id}/contracts", {
      params: { path: { id }, header: { "Idempotency-Key": proposalKey } },
      body: {
        contractDocumentId: uploaded.contractDocumentId,
        termsVersion: input.version,
      },
    }),
  );
}

export async function getContractPdf(id: string, contractId: string) {
  return requireData(
    await brokerApi.GET(
      "/api/v1/issuance-applications/{id}/contracts/{contractId}/pdf",
      {
        params: { path: { id, contractId } },
        parseAs: "blob",
      },
    ),
  );
}

export async function createOffering(key: string, body: OfferingInput) {
  return requireData(
    await brokerApi.POST("/api/v1/offerings", {
      params: { header: { "Idempotency-Key": key } },
      body,
    }),
  );
}
