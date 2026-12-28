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

export async function registerAccountPin(
  token: string,
  id: string,
  key: string,
  accountPin: string,
) {
  const { error, response } = await mtsApi.POST(
    "/api/v1/accounts/{id}/pin-registrations",
    {
      headers: bearer(token),
      params: { path: { id }, header: { "Idempotency-Key": key } },
      body: { accountPin },
    },
  );
  if (response.status !== 204) throw apiError(response, error);
}

export async function verifyAccountPin(
  token: string,
  id: string,
  accountPin: string,
) {
  const { error, response } = await mtsApi.POST(
    "/api/v1/accounts/{id}/pin-verifications",
    {
      headers: bearer(token),
      params: { path: { id } },
      body: { accountPin },
    },
  );
  if (response.status !== 204) throw apiError(response, error);
}
