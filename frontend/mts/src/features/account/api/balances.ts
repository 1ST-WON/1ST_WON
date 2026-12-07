import { apiError, bearer, mtsApi } from "@/shared/api/client";
import { listPageSize } from "@/shared/api/useMtsRead";

export async function getCashBalance(
  token: string,
  id: string,
  signal: AbortSignal,
) {
  const { data, error, response } = await mtsApi.GET(
    "/api/v1/accounts/{id}/cash-balances",
    {
      headers: bearer(token),
      params: { path: { id } },
      signal,
    },
  );
  if (!data) throw apiError(response, error);
  return data;
}

export async function listPositions(
  token: string,
  accountId: string,
  page: number,
  signal: AbortSignal,
) {
  const { data, error, response } = await mtsApi.GET("/api/v1/positions", {
    headers: bearer(token),
    params: { query: { accountId, page, size: listPageSize } },
    signal,
  });
  if (!data) throw apiError(response, error);
  return data;
}

export async function getPosition(
  token: string,
  accountId: string,
  securityId: string,
  signal: AbortSignal,
) {
  const { data, error, response } = await mtsApi.GET(
    "/api/v1/positions/{securityId}",
    {
      headers: bearer(token),
      params: { path: { securityId }, query: { accountId } },
      signal,
    },
  );
  if (response.status === 404) return null;
  if (!data) throw apiError(response, error);
  return data;
}
