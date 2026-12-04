import { requestSession } from "@/shared/lib/request-session";
import {
  API_PREFIX,
  AUTH_HEADER,
  AUTH_SCHEME,
  IDEMPOTENCY_HEADER,
  REQUEST_TIMEOUT_MS,
  backendUrl,
} from "./config";
import { ApiError, BAD_RESPONSE, NOT_CONFIGURED, UNREACHABLE } from "./errors";

type Query = Record<string, string | number | boolean | undefined | null>;

export interface BrokerRequest {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  query?: Query;
  body?: unknown;
  /**
   * 업무 상태를 바꾸는 POST의 멱등 키(Idempotency-Key).
   * 재시도해도 같은 결과가 되도록 호출하는 쪽이 요청 하나당 한 번 만들어 넘긴다.
   */
  idempotencyKey?: string;
  /** "exempt"면 멱등 키를 요구하지 않는다. 로그인·로그아웃에서만 쓴다. */
  idempotency?: "exempt";
  /** false면 토큰을 붙이지 않는다. 로그인 호출에서만 쓴다. */
  authenticated?: boolean;
}

/** 응답 본문과 함께 상태·Location을 돌려주는 호출 결과 */
export interface BrokerResponse<T> {
  data: T;
  status: number;
  /** 202(작업 접수)일 때 결과를 조회할 주소 */
  location?: string;
}

/** 목록 API의 공통 응답: items, page(0부터), size, totalCount */
export interface Page<T> {
  items: T[];
  page: number;
  size: number;
  totalCount: number;
}

/** 오류 응답: application/problem+json */
interface ProblemBody {
  title?: string;
  status?: number;
  detail?: string;
  instance?: string;
  code?: string;
}

function buildUrl(base: string, path: string, query?: Query): string {
  const url = new URL(`${base}${API_PREFIX}${path}`);
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value === undefined || value === null || value === "") continue;
    url.searchParams.set(key, String(value));
  }
  return url.toString();
}

async function readToken(): Promise<string | undefined> {
  return requestSession.getStore();
}

async function readJson(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/**
 * 백엔드 API(`/api/v1/...`)를 서버에서 호출하고 응답 본문과 상태·Location을 돌려준다.
 * 포털 API 서버가 JWT를 붙여 호출한다.
 * 성공 본문은 봉투 없이 그대로 오고, 실패하면 problem+json을 ApiError로 바꿔 던진다.
 */
export async function brokerRequest<T>(
  path: string,
  request: BrokerRequest = {},
): Promise<BrokerResponse<T>> {
  const base = backendUrl();
  if (!base) {
    throw new ApiError(
      503,
      NOT_CONFIGURED,
      "백엔드 주소가 설정되지 않았습니다.",
    );
  }

  const method = request.method ?? "GET";
  // 상태를 바꾸는 POST는 멱등 키가 필수다. 빠뜨린 것은 호출하는 쪽의 코드 오류이므로 요청 전에 막는다.
  if (
    method === "POST" &&
    request.idempotency !== "exempt" &&
    !request.idempotencyKey
  ) {
    throw new Error(`POST ${path} 호출에는 idempotencyKey가 필요합니다.`);
  }

  const headers: Record<string, string> = { Accept: "application/json" };
  if (request.body !== undefined) headers["Content-Type"] = "application/json";
  if (request.idempotencyKey)
    headers[IDEMPOTENCY_HEADER] = request.idempotencyKey;
  if (request.authenticated !== false) {
    const token = await readToken();
    if (!token) throw new ApiError(401, "COMMON-002", "로그인이 필요합니다.");
    headers[AUTH_HEADER] = `${AUTH_SCHEME} ${token}`;
  }

  let response: Response;
  try {
    response = await fetch(buildUrl(base, path, request.query), {
      method,
      headers,
      body:
        request.body === undefined ? undefined : JSON.stringify(request.body),
      cache: "no-store",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch {
    throw new ApiError(503, UNREACHABLE, "서버에 연결할 수 없습니다.");
  }

  const payload = await readJson(response);

  if (!response.ok) {
    const problem = (
      payload && typeof payload === "object" ? payload : {}
    ) as ProblemBody;
    throw new ApiError(
      response.status,
      problem.code ?? "UNKNOWN",
      problem.detail ?? "",
      problem.instance,
    );
  }

  // 204(로그아웃 등)는 본문이 없다.
  if (response.status === 204) {
    return { data: undefined as T, status: 204 };
  }
  // 그 밖의 성공 응답은 JSON 본문이 있어야 한다.
  if (payload === null || payload === undefined) {
    throw new ApiError(
      502,
      BAD_RESPONSE,
      "서버 응답 형식이 올바르지 않습니다.",
    );
  }
  return {
    data: payload as T,
    status: response.status,
    location: response.headers.get("Location") ?? undefined,
  };
}

/** 본문만 필요할 때 쓰는 호출. 202의 Location이 필요하면 brokerRequest를 쓴다. */
export async function brokerFetch<T>(
  path: string,
  request: BrokerRequest = {},
): Promise<T> {
  return (await brokerRequest<T>(path, request)).data;
}
