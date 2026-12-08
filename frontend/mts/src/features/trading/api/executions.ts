import { apiError, bearer, mtsApi } from "@/shared/api/client";
import type { paths } from "@/shared/api/schema";
import { listPageSize } from "@/shared/api/useMtsRead";

export type InvestorExecution =
  paths["/api/v1/executions/{tradeId}"]["get"]["responses"][200]["content"]["application/json"];

export async function listExecutions(
  token: string,
  page: number,
  signal: AbortSignal,
) {
  const { data, error, response } = await mtsApi.GET("/api/v1/executions", {
    headers: bearer(token),
    params: { query: { page, size: listPageSize } },
    signal,
  });
  if (!data) throw apiError(response, error);
  return data;
}

export async function getExecution(
  token: string,
  tradeId: string,
  signal: AbortSignal,
) {
  const { data, error, response } = await mtsApi.GET(
    "/api/v1/executions/{tradeId}",
    { headers: bearer(token), params: { path: { tradeId } }, signal },
  );
  if (!data) throw apiError(response, error);
  return data;
}
