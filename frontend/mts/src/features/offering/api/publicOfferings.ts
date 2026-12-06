import { apiError, bearer, mtsApi, MtsApiError } from "@/shared/api/client";
import { listPageSize } from "@/shared/api/useMtsRead";

export async function listPublicOfferings(
  token: string,
  page: number,
  signal: AbortSignal,
) {
  const { data, error, response } = await mtsApi.GET("/api/v1/offerings", {
    headers: bearer(token),
    params: { query: { page, size: listPageSize } },
    signal,
  });
  if (!data) throw apiError(response, error);
  return data;
}

export async function getPublicOffering(
  token: string,
  id: string,
  signal: AbortSignal,
) {
  const { data, error, response } = await mtsApi.GET("/api/v1/offerings/{id}", {
    headers: bearer(token),
    params: { path: { id } },
    signal,
  });
  if (!data) throw apiError(response, error);
  return data;
}

export async function getDisclosurePdf(
  token: string,
  id: string,
  signal: AbortSignal,
) {
  const { data, error, response } = await mtsApi.GET(
    "/api/v1/offerings/{id}/disclosure",
    {
      headers: {
        ...bearer(token),
        Accept: "application/pdf, application/problem+json",
      },
      params: { path: { id } },
      parseAs: "blob",
      signal,
    },
  );
  if (!data) throw apiError(response, error);
  if (data.type !== "application/pdf" || !data.size) {
    throw new MtsApiError(
      response.status,
      undefined,
      "투자설명서 PDF를 읽을 수 없어요.",
    );
  }
  return data;
}
