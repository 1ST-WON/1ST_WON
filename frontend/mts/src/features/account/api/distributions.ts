import { apiError, bearer, mtsApi } from "@/shared/api/client";

export async function getDistribution(
  token: string,
  securityId: string,
  roundId: string,
  signal: AbortSignal,
) {
  const { data, error, response } = await mtsApi.GET(
    "/api/v1/distributions/{id}",
    {
      headers: bearer(token),
      params: { path: { id: roundId }, query: { securityId } },
      signal,
    },
  );
  if (!data) throw apiError(response, error);
  return data;
}
