import { mockIssuer, selectMockAccount } from "./mock-issuer";

let mockToken = "";
let userId = "";
// HttpOnly 쿠키 흉내. 메모리에만 있어 새로고침하면 사라지므로 mock 모드에서는 새로고침 뒤 로그인 화면으로 간다.
let mockRefresh = "";
let mockRefreshUser = "";
const LATENCY_MS = 200;
const LOGIN_ID = /^[a-z][a-z0-9]{3,19}$/;
const PASSWORD = /^(?=.*[A-Za-z])(?=.*[0-9])[!-~]{8,64}$/;

// 화면 확인용 테스트 계정. 가입한 계정은 새로고침하면 사라진다.
const users = new Map<string, string>([["ceo01", "demo1234"]]);

function problem(status: number, code: string, detail: string) {
  return Response.json(
    { type: "about:blank", title: code, status, code, detail },
    { status, headers: { "Content-Type": "application/problem+json" } },
  );
}

const wait = () => new Promise((resolve) => setTimeout(resolve, LATENCY_MS));

// 화면이 JWT의 sub로 같은 사용자인지 보므로 모양만 JWT로 만든다. 서명은 없다.
function mockJwt(sub: string) {
  const payload = btoa(JSON.stringify({ sub }))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
  return `mock.${payload}.${crypto.randomUUID()}`;
}

function accessFor(sub: string) {
  mockToken = mockJwt(sub);
  return Response.json({
    accessToken: mockToken,
    expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
  });
}

const isBrowser = (request: Request) =>
  request.headers.get("X-Issuer-Auth") === "browser";

export async function mockFetch(request: Request) {
  await wait();
  const path = new URL(request.url).pathname;

  if (path.endsWith("/auth/login")) {
    const body = await request.json();
    if (users.get(body.loginId) !== body.password) {
      return problem(
        401,
        "AUTH-001",
        "아이디 또는 비밀번호가 올바르지 않습니다.",
      );
    }
    selectMockAccount(body.loginId);
    userId = String([...users.keys()].indexOf(body.loginId) + 1);
    if (isBrowser(request)) {
      mockRefresh = crypto.randomUUID();
      mockRefreshUser = userId;
    }
    return accessFor(userId);
  }

  if (path.endsWith("/auth/refresh")) {
    if (!isBrowser(request))
      return problem(403, "COMMON-003", "접근 권한이 없습니다.");
    if (!mockRefresh || mockRefreshUser !== userId)
      return problem(401, "AUTH-004", "로그인이 필요합니다.");
    mockRefresh = crypto.randomUUID();
    return accessFor(userId);
  }

  if (path.endsWith("/auth/register")) {
    const body = await request.json();
    if (!LOGIN_ID.test(body.loginId) || !PASSWORD.test(body.password)) {
      return problem(
        400,
        "COMMON-001",
        "입력 형식 또는 필수값을 확인해 주세요.",
      );
    }
    if (users.has(body.loginId)) {
      return problem(409, "AUTH-006", "이미 사용 중인 아이디입니다.");
    }
    users.set(body.loginId, body.password);
    return Response.json(
      { userId: String(users.size), loginId: body.loginId },
      { status: 201 },
    );
  }

  if (request.headers.get("Authorization") !== `Bearer ${mockToken}`) {
    return problem(401, "AUTH-003", "로그인이 필요합니다.");
  }
  const issuer = await mockIssuer(request);
  if (issuer) return issuer;
  if (path.endsWith("/auth/logout")) {
    mockRefresh = "";
    return new Response(null, { status: 204 });
  }
  if (path.endsWith("/auth/me")) {
    return Response.json({
      userId,
      role: "USER",
      status: "ACTIVE",
    });
  }
  return problem(404, "COMMON-004", "요청한 정보를 찾을 수 없습니다.");
}
