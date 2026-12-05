import createClient from "openapi-fetch";
import { ApiError, AUTH_REQUIRED, toApiError, unreachable } from "./errors";
import { isMockMode } from "@/shared/config/env";
import type { paths } from "./schema";

const baseUrl = import.meta.env.VITE_ISSUER_API_BASE_URL ?? "/issuer";

type Access = { accessToken: string; expiresAt: string };
let access: Access | undefined;
const observers = new Set<() => void>();

async function send(request: Request) {
  if (isMockMode) {
    const { mockFetch } = await import("./mock-auth");
    return mockFetch(request);
  }
  try {
    return await fetch(request);
  } catch {
    throw unreachable();
  }
}

const raw = createClient<paths>({ baseUrl, cache: "no-store", fetch: send });

function notify() {
  for (const listener of observers) listener();
}

function forgetAccess() {
  access = undefined;
  notify();
}

function isExpired(active: Access) {
  return Date.parse(active.expiresAt) <= Date.now();
}

export function subscribeToIssuerAccess(listener: () => void) {
  observers.add(listener);
  return () => {
    observers.delete(listener);
  };
}

export function hasIssuerAccess() {
  return access !== undefined && !isExpired(access);
}

export async function signInIssuer(loginId: string, password: string) {
  const { data, error, response } = await raw.POST(
    "/api/v1/issuer/auth/login",
    { body: { loginId, password } },
  );
  if (!data) throw toApiError(response, error);
  access = data;
  notify();
}

export async function registerIssuer(loginId: string, password: string) {
  const { data, error, response } = await raw.POST(
    "/api/v1/issuer/auth/register",
    { body: { loginId, password } },
  );
  if (!data) throw toApiError(response, error);
}

export async function signOutIssuer() {
  const active = access;
  if (!active) return;
  try {
    const { response, error } = await raw.POST("/api/v1/issuer/auth/logout", {
      headers: { Authorization: `Bearer ${active.accessToken}` },
    });
    if (!response.ok) throw toApiError(response, error);
  } finally {
    forgetAccess();
  }
}

// Issuer 백엔드에 refresh가 아직 없다. 생기면 여기서 401을 한 번 갱신한 뒤 재시도한다.
async function withBearer(request: Request) {
  const active = access;
  if (!active || isExpired(active)) {
    forgetAccess();
    throw new ApiError(401, AUTH_REQUIRED, "로그인이 필요합니다.");
  }
  const next = request.clone();
  next.headers.set("Authorization", `Bearer ${active.accessToken}`);
  const response = await send(next);
  if (response.status === 401) forgetAccess();
  return response;
}

export const issuerApi = createClient<paths>({
  baseUrl,
  cache: "no-store",
  fetch: withBearer,
});
