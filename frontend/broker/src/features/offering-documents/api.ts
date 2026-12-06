import { brokerApi } from "@/shared/api/browser-auth";
import { requireData } from "@/shared/api/require-data";
import type { paths } from "@/shared/api/schema";

type FilingPath = paths["/api/v1/offerings/{id}/filing-results"];
type PublicationPath = paths["/api/v1/offerings/{id}/publications"];
type AttachmentPath =
  paths["/api/v1/offerings/{id}/filing-results/attachments/{type}"];
type FilingQuery = NonNullable<
  paths["/api/v1/offerings/filing-results"]["get"]["parameters"]["query"]
>;
type PublicationQuery = NonNullable<
  paths["/api/v1/offerings/publications"]["get"]["parameters"]["query"]
>;

export type FilingStatus = NonNullable<FilingQuery["status"]>;
export type PublicationStatus = NonNullable<PublicationQuery["status"]>;
export type FilingDetail =
  FilingPath["get"]["responses"][200]["content"]["application/json"];
export type PublicationDetail =
  PublicationPath["get"]["responses"][200]["content"]["application/json"];
export type AttachmentType =
  AttachmentPath["get"]["parameters"]["path"]["type"];
export type FilingFiles = {
  filing: File;
  disclosure: File;
  ipValuation?: File;
};

export const filingKey = ["offering-filings"] as const;
export const publicationKey = ["offering-publications"] as const;

export async function listFilings(query: FilingQuery, signal: AbortSignal) {
  return requireData(
    await brokerApi.GET("/api/v1/offerings/filing-results", {
      params: { query },
      signal,
    }),
  );
}

export async function getFiling(id: string, signal: AbortSignal) {
  return requireData(
    await brokerApi.GET("/api/v1/offerings/{id}/filing-results", {
      params: { path: { id } },
      signal,
    }),
  );
}

export async function listPublications(
  query: PublicationQuery,
  signal: AbortSignal,
) {
  return requireData(
    await brokerApi.GET("/api/v1/offerings/publications", {
      params: { query },
      signal,
    }),
  );
}

export async function getPublication(
  id: string,
  signal: AbortSignal,
  includeSettlement = false,
) {
  return requireData(
    await brokerApi.GET("/api/v1/offerings/{id}/publications", {
      params: {
        path: { id },
        query: includeSettlement ? { includeSettlement } : undefined,
      },
      signal,
    }),
  );
}

export async function uploadFiling(
  id: string,
  key: string,
  files: FilingFiles,
) {
  const body = new FormData();
  body.append("filing", files.filing);
  body.append("disclosure", files.disclosure);
  if (files.ipValuation) body.append("ipValuation", files.ipValuation);
  return requireData(
    await brokerApi.POST("/api/v1/offerings/{id}/filing-results", {
      params: { path: { id }, header: { "Idempotency-Key": key } },
      body: {
        filing: files.filing.name,
        disclosure: files.disclosure.name,
        ipValuation: files.ipValuation?.name,
      },
      bodySerializer: () => body,
    }),
  );
}

export async function publishOffering(
  id: string,
  key: string,
  expectedVersion: number,
) {
  return requireData(
    await brokerApi.POST("/api/v1/offerings/{id}/publications", {
      params: { path: { id }, header: { "Idempotency-Key": key } },
      body: { expectedVersion },
    }),
  );
}

export async function getFilingPdf(id: string, type?: AttachmentType) {
  if (type) {
    return requireData(
      await brokerApi.GET(
        "/api/v1/offerings/{id}/filing-results/attachments/{type}",
        {
          params: { path: { id, type } },
          parseAs: "blob",
        },
      ),
    );
  }
  return requireData(
    await brokerApi.GET("/api/v1/offerings/{id}/filing-results/file", {
      params: { path: { id } },
      parseAs: "blob",
    }),
  );
}

export async function getDisclosurePdf(id: string) {
  return requireData(
    await brokerApi.GET("/api/v1/offerings/{id}/disclosures/file", {
      params: { path: { id } },
      parseAs: "blob",
    }),
  );
}
