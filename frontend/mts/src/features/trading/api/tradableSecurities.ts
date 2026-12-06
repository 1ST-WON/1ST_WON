import { apiError, bearer, mtsApi } from "@/shared/api/client";
import { listPageSize } from "@/shared/api/useMtsRead";

export async function listTradableSecurities(
  token: string,
  page: number,
  signal: AbortSignal,
) {
  const { data, error, response } = await mtsApi.GET(
    "/api/v1/tradable-securities",
    {
      headers: bearer(token),
      params: { query: { page, size: listPageSize } },
      signal,
    },
  );
  if (!data) throw apiError(response, error);
  return data;
}

export async function getTradableSecurity(
  token: string,
  id: string,
  signal: AbortSignal,
) {
  const { data, error, response } = await mtsApi.GET(
    "/api/v1/tradable-securities/{id}",
    {
      headers: bearer(token),
      params: { path: { id } },
      signal,
    },
  );
  if (!data) throw apiError(response, error);
  return data;
}
