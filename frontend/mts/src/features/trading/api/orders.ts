import { apiError, bearer, mtsApi } from "@/shared/api/client";
import type { paths } from "@/shared/api/schema";
import { listPageSize } from "@/shared/api/useMtsRead";

export type OrderInput =
  paths["/api/v1/orders"]["post"]["requestBody"]["content"]["application/json"];
export type InvestorOrder =
  paths["/api/v1/orders/{id}"]["get"]["responses"][200]["content"]["application/json"];

export async function validateOrder(token: string, body: OrderInput) {
  const { data, error, response } = await mtsApi.POST(
    "/api/v1/order-validations",
    {
      headers: bearer(token),
      body,
    },
  );
  if (!data) throw apiError(response, error);
  return data;
}

export async function createOrder(
  token: string,
  key: string,
  body: OrderInput,
) {
  const { data, error, response } = await mtsApi.POST("/api/v1/orders", {
    headers: bearer(token),
    params: { header: { "Idempotency-Key": key } },
    body,
  });
  if (!data) throw apiError(response, error);
  return data;
}

export async function listOrders(
  token: string,
  page: number,
  signal: AbortSignal,
) {
  const { data, error, response } = await mtsApi.GET("/api/v1/orders", {
    headers: bearer(token),
    params: { query: { page, size: listPageSize } },
    signal,
  });
  if (!data) throw apiError(response, error);
  return data;
}

export async function getOrder(token: string, id: string, signal: AbortSignal) {
  const { data, error, response } = await mtsApi.GET("/api/v1/orders/{id}", {
    headers: bearer(token),
    params: { path: { id } },
    signal,
  });
  if (!data) throw apiError(response, error);
  return data;
}
