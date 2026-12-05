import createClient from "openapi-fetch";
import type { paths } from "./schema";

const baseUrl = import.meta.env?.VITE_BROKER_API_BASE_URL ?? "";
const raw = createClient<paths>({ baseUrl, cache: "no-store" });
const authHeaders = { "X-Broker-Auth": "browser" };
type Access = { accessToken: string; expiresAt: string };
let access: Access | undefined;
let refreshing: Promise<Access | undefined> | undefined;
const observers = new Set<(authenticated: boolean) => void>();

export class BrokerAuthError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

function authError(response: Response, body: unknown) {
  const detail =
    body && typeof body === "object" && "detail" in body
      ? body.detail
      : undefined;
  return new BrokerAuthError(
    response.status,
    typeof detail === "string" ? detail : "인증 요청을 처리하지 못했습니다.",
  );
}

export function subscribeToBrokerAccess(
  listener: (authenticated: boolean) => void,
) {
  observers.add(listener);
  return () => {
    observers.delete(listener);
  };
}

function forgetAccess() {
  access = undefined;
  for (const listener of observers) listener(false);
}

async function withAuthCookie<T>(action: () => Promise<T>): Promise<T> {
  return navigator.locks
    ? navigator.locks.request("broker-auth-cookie", action)
    : action();
}

function refreshAccess(): Promise<Access | undefined> {
  refreshing ??= withAuthCookie(async () => {
    const { data, error, response } = await raw.POST(
      "/api/v1/broker/auth/refresh",
      {
        params: { header: { "X-Broker-Auth": "browser" } },
      },
    );
    if (response.status === 401 || response.status === 403) {
      forgetAccess();
      return undefined;
    }
    if (!data) throw authError(response, error);
    access = data;
    return data;
  }).finally(() => {
    refreshing = undefined;
  });
  return refreshing;
}

export async function signInBroker(loginId: string, password: string) {
  await withAuthCookie(async () => {
    const { data, error, response } = await raw.POST(
      "/api/v1/broker/auth/login",
      {
        body: { loginId, password },
        headers: authHeaders,
      },
    );
    if (!data) throw authError(response, error);
    access = data;
    for (const listener of observers) listener(true);
  });
}

export function hasBrokerAccess() {
  return Boolean(access);
}

export async function restoreBrokerAccess() {
  if (!access && !(await refreshAccess())) return false;
  const { data, error, response } = await brokerApi.GET(
    "/api/v1/broker/auth/me",
  );
  if (response.status === 401 || response.status === 403) {
    forgetAccess();
    return false;
  }
  if (!data) throw authError(response, error);
  return true;
}

export async function signOutBroker() {
  if (access && Date.parse(access.expiresAt) <= Date.now()) {
    await refreshAccess();
  }
  await withAuthCookie(async () => {
    const active = access;
    if (!active) return;
    const { response, error } = await raw.POST("/api/v1/broker/auth/logout", {
      headers: {
        ...authHeaders,
        Authorization: `Bearer ${active.accessToken}`,
      },
    });
    if (!response.ok) throw authError(response, error);
    forgetAccess();
  });
}

async function withBearer(request: Request) {
  const active = access;
  if (!active) throw new BrokerAuthError(401, "로그인이 필요합니다.");
  const send = (token: Access) => {
    const next = request.clone();
    next.headers.set("Authorization", `Bearer ${token.accessToken}`);
    return fetch(next);
  };
  const response = await send(active);
  if (response.status !== 401) return response;
  const problem: { code?: string } | null = await response
    .clone()
    .json()
    .catch(() => null);
  if (problem?.code !== "AUTH-005") return response;
  const next = access === active ? await refreshAccess() : access;
  return next ? send(next) : response;
}

export const brokerApi = createClient<paths>({
  baseUrl,
  cache: "no-store",
  fetch: withBearer,
});
