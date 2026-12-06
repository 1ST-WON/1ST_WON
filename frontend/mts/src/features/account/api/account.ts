import { apiError, bearer, mtsApi } from "@/shared/api/client";

export async function getAccount(accessToken: string, signal: AbortSignal) {
  const { data, error, response } = await mtsApi.GET("/api/v1/accounts", {
    headers: bearer(accessToken),
    signal,
  });
  if (response.status === 404 && error?.code === "COMMON-004") return null;
  if (!data) throw apiError(response, error);
  return data;
}

export async function openAccount(
  accessToken: string,
  key: string,
  accountPin: string,
) {
  const { data, error, response } = await mtsApi.POST("/api/v1/accounts", {
    headers: bearer(accessToken),
    params: { header: { "Idempotency-Key": key } },
    body: { accountPin },
  });
  if (!data) throw apiError(response, error);
  return data;
}
