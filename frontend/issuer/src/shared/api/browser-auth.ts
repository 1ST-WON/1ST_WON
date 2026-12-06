import { clearIssuerSession } from "./session";
import createClient from "openapi-fetch";
import { ApiError, AUTH_REQUIRED, toApiError, unreachable } from "./errors";
import { isMockMode } from "@/shared/config/env";
import type { paths } from "./schema";

const baseUrl = import.meta.env?.VITE_ISSUER_API_BASE_URL ?? "/issuer";

// access 토큰은 메모리에만 둔다. refresh 토큰은 서버가 HttpOnly 쿠키로만 주고받아 스크립트가 읽을 수 없다.
// 이 탭에서 로그인한 적이 있는지만 남겨, 새로고침 뒤에는 refresh를 한 번 시도하고 보호 경로 진입을 첫 방문과 구분한다.
// 로그아웃·만료 뒤에도 지우지 않는다. 탭을 닫으면 sessionStorage와 함께 사라진다.
export const SIGNED_IN_BEFORE_KEY = "issuer.signed-in-before";
// setTimeout이 받는 최대 지연(약 24.8일). 이보다 먼 만료는 나눠서 기다린다.
const MAX_TIMER_MS = 2_147_483_647;
// 만료 직전에 미리 갱신해 만료 순간에 도착한 응답이 버려지는 일을 줄인다.
const REFRESH_LEAD_MS = 30_000;
// 서버는 이 헤더가 있을 때만 refresh 쿠키를 주고받는다(CSRF 대응, Broker와 같은 방식).
const AUTH_HEADERS = { "X-Issuer-Auth": "browser" } as const;
const REFRESH = { params: { header: AUTH_HEADERS } };
const AUTH_COOKIE_LOCK = "issuer-auth-cookie";

type Access = { accessToken: string; expiresAt: string };
let access: Access | undefined;
// 지금 토큰의 사용자. refresh 결과가 다른 사용자(다른 탭에서 바꿔 로그인한 쿠키)면 받지 않는다.
let accessSubject: string | undefined;
let restoring = false;
let refreshing: Promise<Access | undefined> | undefined;
let cookieQueue: Promise<unknown> = Promise.resolve();
// 로그인·로그아웃·만료 때마다 1씩 오른다. 요청과 성공 콜백이 시작할 때의 값과 다르면 다른 사용자의 화면이다.
let session = 0;
// 로그인 시도마다 1씩 오른다. 먼저 보낸 로그인 응답이 늦게 와도 나중 시도의 토큰을 덮어쓰지 않게 한다.
let loginAttempt = 0;
let expiryTimer: ReturnType<typeof setTimeout> | undefined;
const observers = new Set<() => void>();

/** anonymous: 이 탭에서 아직 로그인하지 않음, restoring: 새로고침 뒤 refresh로 되살리는 중, ended: 로그아웃·만료로 끝남 */
export type IssuerAccessState = "anonymous" | "restoring" | "active" | "ended";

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
  accessSubject = undefined;
  notify();
}

function isExpired(active: Access) {
  return Date.parse(active.expiresAt) <= Date.now();
}

function remainingMs(active: Access) {
  return Date.parse(active.expiresAt) - Date.now();
}

function startTimer(run: () => void, delay: number) {
  clearTimeout(expiryTimer);
  expiryTimer = setTimeout(run, Math.min(Math.max(delay, 0), MAX_TIMER_MS));
  // 브라우저는 숫자를 돌려줘 아무 일도 없다. Node(테스트)에서는 이 타이머 하나 때문에 프로세스가 끝나지 않는 것을 막는다.
  (expiryTimer as { unref?: () => void }).unref?.();
}

function scheduleExpiry(active: Access) {
  startTimer(
    () => {
      if (access !== active) return;
      if (remainingMs(active) > REFRESH_LEAD_MS) scheduleExpiry(active);
      else void renewBeforeExpiry(active);
    },
    remainingMs(active) - REFRESH_LEAD_MS,
  );
}

// 갱신이 거절되면 세션을 끝낸다. 네트워크 오류 등으로 갱신하지 못하면 만료 시각까지는 지금 토큰을 쓰고 그때 끝낸다.
async function renewBeforeExpiry(active: Access) {
  try {
    if (await refreshAccess()) return;
  } catch {
    if (access === active && !isExpired(active)) {
      startTimer(() => {
        if (access === active) forgetAccess();
      }, remainingMs(active));
      return;
    }
  }
  if (access === active) forgetAccess();
}

// 회전한 쿠키를 다른 탭이 옛 값으로 다시 보내면 재사용으로 보고 모든 세션이 폐기된다.
// 쿠키를 쓰는 요청(로그인·갱신·로그아웃)은 탭 사이에서도 하나씩 보낸다. Web Locks가 없으면 이 탭 안에서만 줄을 세운다.
function withAuthCookie<T>(action: () => Promise<T>): Promise<T> {
  if (typeof navigator !== "undefined" && navigator.locks)
    return navigator.locks.request(AUTH_COOKIE_LOCK, action) as Promise<T>;
  const run = cookieQueue.then(action, action);
  // 줄만 이어 붙인다. 실패는 run을 받은 호출자에게 그대로 간다.
  cookieQueue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

// JWT의 sub만 읽는다. 서명 검증은 서버가 하고, 여기서는 같은 사용자의 토큰인지만 본다.
function subjectOf(token: string) {
  const payload = token.split(".")[1];
  if (!payload) return undefined;
  try {
    const json = atob(payload.replace(/-/g, "+").replace(/_/g, "/"));
    const sub: unknown = JSON.parse(json).sub;
    return typeof sub === "string" ? sub : undefined;
  } catch {
    return undefined;
  }
}

function adopt(next: Access) {
  access = next;
  accessSubject = subjectOf(next.accessToken);
  scheduleExpiry(next);
  notify();
}

// 동시에 여러 요청이 401을 받아도 refresh는 한 번만 보낸다. 거절(401·403)이면 undefined, 그 밖의 실패는 예외다.
// 보내는 동안 로그인·로그아웃으로 세션이 바뀌었거나 다른 사용자의 토큰이 오면 결과를 버린다.
function refreshAccess(): Promise<Access | undefined> {
  refreshing ??= sendRefresh().finally(() => {
    refreshing = undefined;
  });
  return refreshing;
}

async function sendRefresh() {
  const started = session;
  const subject = accessSubject;
  return withAuthCookie(async () => {
    const { data, error, response } = await raw.POST(
      "/api/v1/issuer/auth/refresh",
      REFRESH,
    );
    if (started !== session) return undefined;
    if (!data) {
      if (response.status === 401 || response.status === 403) return undefined;
      throw toApiError(response, error);
    }
    const next = subjectOf(data.accessToken);
    if (subject !== undefined && next !== subject) return undefined;
    adopt(data);
    return data;
  });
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
  if (restoring) return "restoring";
  return signedInBefore() ? "ended" : "anonymous";
}

/** 앱 시작 때 부른다. 이 탭에서 로그인한 적이 있으면 refresh 쿠키로 한 번 되살린다. 거절되면 false(로그인 화면). */
export async function restoreIssuerAccess() {
  if (access || restoring || !signedInBefore()) return hasIssuerAccess();
  restoring = true;
  notify();
  try {
    return (await refreshAccess()) !== undefined;
  } finally {
    restoring = false;
    notify();
  }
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
  await withAuthCookie(async () => {
    const { data, error, response } = await raw.POST(
      "/api/v1/issuer/auth/login",
      { body: { loginId, password }, headers: AUTH_HEADERS },
    );
    if (attempt !== loginAttempt) return;
    if (!data) throw toApiError(response, error);
    session++;
    clearIssuerSession();
    sessionStorage.setItem(SIGNED_IN_BEFORE_KEY, "true");
    adopt(data);
  });
}

export async function registerIssuer(loginId: string, password: string) {
  const { data, error, response } = await raw.POST(
    "/api/v1/issuer/auth/register",
    { body: { loginId, password } },
  );
  if (!data) throw toApiError(response, error);
}

// 화면은 바로 로그아웃한다. 진행 중이던 refresh 결과는 세션 번호가 바뀌어 버려진다.
// 서버의 refresh 쿠키를 폐기하려면 유효한 access 토큰이 필요해, 만료됐으면 쿠키로 한 번 갱신한 뒤 로그아웃한다.
export async function signOutIssuer() {
  const active = access;
  if (!active) return;
  forgetAccess();
  await withAuthCookie(async () => {
    let token = active.accessToken;
    if (isExpired(active)) {
      const renewed = await raw.POST("/api/v1/issuer/auth/refresh", REFRESH);
      if (!renewed.data) return;
      token = renewed.data.accessToken;
    }
    const { response, error } = await raw.POST("/api/v1/issuer/auth/logout", {
      headers: { ...AUTH_HEADERS, Authorization: `Bearer ${token}` },
    });
    if (!response.ok) throw toApiError(response, error);
  });
}

// 요청 중 갱신은 거절이든 서버·네트워크 오류든 실패로 본다. 호출한 쪽이 원래 401로 세션을 끝내 로그인 화면으로 보낸다.
async function renewOnce() {
  try {
    return await refreshAccess();
  } catch {
    return undefined;
  }
}

function loginRequired() {
  return new ApiError(401, AUTH_REQUIRED, "로그인이 필요합니다.");
}

function withToken(request: Request, token: Access) {
  const next = request.clone();
  next.headers.set("Authorization", `Bearer ${token.accessToken}`);
  return send(next);
}

// 만료됐거나 401이면 refresh를 한 번 하고 원래 요청을 한 번만 다시 보낸다.
// 갱신이 거절되면 원래 401을 돌려주고, 아래 sameSession이 세션을 끝낸다.
async function withBearer(request: Request) {
  const started = session;
  let active = access;
  if (!active) throw loginRequired();
  if (isExpired(active)) {
    const renewed = await renewOnce();
    if (started !== session) throw sessionChanged();
    if (!renewed) {
      forgetAccess();
      throw loginRequired();
    }
    active = renewed;
  }
  let response = await withToken(request, active);
  if (response.status === 401 && started === session) {
    const renewed = access && access !== active ? access : await renewOnce();
    if (started !== session) throw sessionChanged();
    if (renewed) response = await withToken(request, renewed);
  }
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
