import { clearIssuerSession } from "./session";
import createClient from "openapi-fetch";
import { ApiError, AUTH_REQUIRED, toApiError, unreachable } from "./errors";
import { isMockMode } from "@/shared/config/env";
import type { paths } from "./schema";

const baseUrl = import.meta.env?.VITE_ISSUER_API_BASE_URL ?? "/issuer";

// 토큰은 메모리에만 둔다. 이 탭에서 로그인한 적이 있는지만 남겨 새로고침 뒤의 보호 경로 진입을 첫 방문과 구분한다.
// 로그아웃·만료 뒤에도 지우지 않는다. 탭을 닫으면 sessionStorage와 함께 사라진다.
export const SIGNED_IN_BEFORE_KEY = "issuer.signed-in-before";
// setTimeout이 받는 최대 지연(약 24.8일). 이보다 먼 만료는 나눠서 기다린다.
const MAX_TIMER_MS = 2_147_483_647;

type Access = { accessToken: string; expiresAt: string };
let access: Access | undefined;
// 로그인·로그아웃·만료 때마다 1씩 오른다. 요청과 성공 콜백이 시작할 때의 값과 다르면 다른 사용자의 화면이다.
let session = 0;
// 로그인 시도마다 1씩 오른다. 먼저 보낸 로그인 응답이 늦게 와도 나중 시도의 토큰을 덮어쓰지 않게 한다.
let loginAttempt = 0;
let expiryTimer: ReturnType<typeof setTimeout> | undefined;
const observers = new Set<() => void>();

/** anonymous: 이 탭에서 아직 로그인하지 않음, ended: 로그아웃·만료로 끝남 */
export type IssuerAccessState = "anonymous" | "active" | "ended";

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
  session++;
  clearTimeout(expiryTimer);
  expiryTimer = undefined;
  clearIssuerSession();
  access = undefined;
  notify();
}

function isExpired(active: Access) {
  return Date.parse(active.expiresAt) <= Date.now();
}

function scheduleExpiry(active: Access) {
  clearTimeout(expiryTimer);
  const remaining = Date.parse(active.expiresAt) - Date.now();
  expiryTimer = setTimeout(
    () => {
      if (access !== active) return;
      if (isExpired(active)) forgetAccess();
      else scheduleExpiry(active);
    },
    Math.min(Math.max(remaining, 0), MAX_TIMER_MS),
  );
  // 브라우저는 숫자를 돌려줘 아무 일도 없다. Node(테스트)에서는 이 타이머 하나 때문에 프로세스가 끝나지 않는 것을 막는다.
  (expiryTimer as { unref?: () => void }).unref?.();
}

function signedInBefore() {
  return sessionStorage.getItem(SIGNED_IN_BEFORE_KEY) === "true";
}

function sessionChanged() {
  return new ApiError(401, AUTH_REQUIRED, "로그인 정보가 변경되었습니다.");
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

export function issuerAccessState(): IssuerAccessState {
  if (hasIssuerAccess()) return "active";
  return signedInBefore() ? "ended" : "anonymous";
}

export function currentIssuerSession() {
  return session;
}

/** 시작할 때 잡은 세션이 지금도 같고 만료되지 않았는지. 만료 타이머가 늦게 돌아도 시각으로 다시 본다. */
export function isIssuerSessionActive(started: number) {
  return started === session && hasIssuerAccess();
}

export async function signInIssuer(loginId: string, password: string) {
  const attempt = ++loginAttempt;
  const { data, error, response } = await raw.POST(
    "/api/v1/issuer/auth/login",
    { body: { loginId, password } },
  );
  if (attempt !== loginAttempt) return;
  if (!data) throw toApiError(response, error);
  session++;
  clearIssuerSession();
  access = data;
  sessionStorage.setItem(SIGNED_IN_BEFORE_KEY, "true");
  scheduleExpiry(data);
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
  const started = session;
  try {
    const { response, error } = await raw.POST("/api/v1/issuer/auth/logout", {
      headers: { Authorization: `Bearer ${active.accessToken}` },
    });
    if (!response.ok) throw toApiError(response, error);
  } finally {
    if (session === started) forgetAccess();
  }
}

// Issuer 백엔드에 refresh가 아직 없다. 생기면 401을 한 번 갱신한 뒤 재시도한다.
async function withBearer(request: Request) {
  const active = access;
  if (!active || isExpired(active)) {
    if (active) forgetAccess();
    throw new ApiError(401, AUTH_REQUIRED, "로그인이 필요합니다.");
  }
  const started = session;
  const next = request.clone();
  next.headers.set("Authorization", `Bearer ${active.accessToken}`);
  const response = await send(next);
  if (!isIssuerSessionActive(started)) throw sessionChanged();
  return response;
}

const client = createClient<paths>({
  baseUrl,
  cache: "no-store",
  fetch: withBearer,
});

// 본문은 헤더보다 늦게 올 수 있어, 다 읽은 뒤에 같은 세션의 요청인지 다시 본다.
// 다른 세션(전환·만료)의 응답이면 AUTH_REQUIRED로 버린다. 같은 세션의 401이면 세션을 끝내고 서버 오류를 그대로 돌려준다.
function sameSession<M extends (...args: never[]) => Promise<unknown>>(
  call: M,
) {
  const guarded = async (...args: Parameters<M>) => {
    const started = session;
    const result = await call(...args);
    if (!isIssuerSessionActive(started)) throw sessionChanged();
    if ((result as { response: Response }).response.status === 401)
      forgetAccess();
    return result;
  };
  return guarded as unknown as M;
}

export const issuerApi: typeof client = {
  ...client,
  GET: sameSession(client.GET),
  POST: sameSession(client.POST),
  PUT: sameSession(client.PUT),
  PATCH: sameSession(client.PATCH),
  DELETE: sameSession(client.DELETE),
};
