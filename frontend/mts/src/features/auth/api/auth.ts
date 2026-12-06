import { apiError, bearer, mtsApi } from "@/shared/api/client";
import type { paths } from "@/shared/api/schema";

export type LoginInput =
  paths["/api/v1/mts/auth/login"]["post"]["requestBody"]["content"]["application/json"];
type SignupInput =
  paths["/api/v1/mts/auth/register"]["post"]["requestBody"]["content"]["application/json"];

export async function login(input: LoginInput) {
  const { data, error, response } = await mtsApi.POST(
    "/api/v1/mts/auth/login",
    {
      body: input,
    },
  );
  if (!data) throw apiError(response, error);
  return data;
}

export async function register(input: SignupInput) {
  const { response, error } = await mtsApi.POST("/api/v1/mts/auth/register", {
    body: input,
  });
  if (!response.ok) throw apiError(response, error);
}

export async function getCurrentUser(
  accessToken: string,
  signal?: AbortSignal,
) {
  const { data, error, response } = await mtsApi.GET("/api/v1/auth/me", {
    headers: bearer(accessToken),
    signal,
  });
  if (!data) throw apiError(response, error);
  return data;
}

export async function logout(accessToken: string) {
  const { response, error } = await mtsApi.POST("/api/v1/mts/auth/logout", {
    headers: bearer(accessToken),
  });
  if (!response.ok) throw apiError(response, error);
}
