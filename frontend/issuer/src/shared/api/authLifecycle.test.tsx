import "@/shared/test/dom";
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { Link, MemoryRouter, Route, Routes } from "react-router-dom";
import { RegisterForm } from "@/features/auth/components/RegisterForm";
import { RequireAuth } from "@/features/auth/components/RouteGuards";
import { LocationProbe, readLocation } from "@/shared/test/LocationProbe";
import { fakeIssuerServer } from "@/shared/test/fakeIssuerServer";
import {
  hasIssuerAccess,
  issuerApi,
  signInIssuer,
  signOutIssuer,
} from "./browser-auth";
import { ApiError, AUTH_REQUIRED, toApiError } from "./errors";
import { queryClient } from "./session";
import { isSameIssuerSession, rememberIssuerSession } from "./sessionGuard";

const WAIT = { timeout: 5000 };
const soon = (ms: number) => new Date(Date.now() + ms).toISOString();
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function companies() {
  const { data, error, response } = await issuerApi.GET("/api/v1/companies");
  if (!data) throw toApiError(response, error);
  return data;
}

test("토큰 만료 시각이 지나면 세션을 끝내고 업무 캐시·첨부 기록을 비우며 로그인 화면으로 보낸다", async (t) => {
  // given
  fakeIssuerServer(t, {}, { usera: { expiresAt: soon(400) } });
  await signInIssuer("usera", "test-password1");
  queryClient.setQueryData(["companies"], { items: ["A"] });
  sessionStorage.setItem("issuer.docs.project-a", "[]");
  render(
    <MemoryRouter initialEntries={["/projects/project-a"]}>
      <Routes>
        <Route path="/login" element={<p>로그인 화면</p>} />
        <Route element={<RequireAuth />}>
          <Route path="/projects/:pid" element={<p>사업 상세</p>} />
        </Route>
      </Routes>
      <LocationProbe />
    </MemoryRouter>,
  );
  const before = screen.queryByText("사업 상세") !== null;

  // when
  await waitFor(() => screen.getByText("로그인 화면"), WAIT);

  // then
  assert.equal(before, true);
  assert.equal(hasIssuerAccess(), false);
  assert.equal(queryClient.getQueryCache().getAll().length, 0);
  assert.equal(sessionStorage.getItem("issuer.docs.project-a"), null);
  assert.deepEqual(readLocation(screen.getByTestId("location")), {
    pathname: "/login",
    state: null,
  });
});

test("만료 전에 시작해 만료 뒤에 도착한 응답과 성공 콜백 조건은 무시된다", async (t) => {
  // given
  const respond = Promise.withResolvers<void>();
  fakeIssuerServer(
    t,
    {
      "GET /companies": async () => {
        await respond.promise;
        return Response.json({ items: [], page: 0, size: 20, totalCount: 0 });
      },
    },
    { usera: { expiresAt: soon(200) } },
  );
  await signInIssuer("usera", "test-password1");
  const started = rememberIssuerSession();
  const pending = companies().catch((error: unknown) => error);

  // when
  await sleep(400);
  respond.resolve();
  const result = await pending;

  // then
  assert.ok(result instanceof ApiError);
  assert.equal(result.code, AUTH_REQUIRED);
  assert.equal(isSameIssuerSession(started), false);
});

test("만료 타이머가 아직 돌지 않았어도 만료 시각이 지나면 성공 콜백 조건이 거짓이다", async (t) => {
  // given
  fakeIssuerServer(t, {}, { usera: { expiresAt: soon(60_000) } });
  await signInIssuer("usera", "test-password1");
  const started = rememberIssuerSession();
  const beforeExpiry = isSameIssuerSession(started);
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() });

  // when
  t.mock.timers.setTime(Date.now() + 120_000);

  // then
  assert.equal(beforeExpiry, true);
  assert.equal(isSameIssuerSession(started), false);
  assert.equal(hasIssuerAccess(), false);
});

test("먼저 보낸 로그인 응답이 늦게 와도 나중에 로그인한 계정의 토큰을 덮어쓰지 않는다", async (t) => {
  // given
  const lateA = Promise.withResolvers<void>();
  const seen: (string | null)[] = [];
  fakeIssuerServer(
    t,
    {
      "GET /companies": (request) => {
        seen.push(request.headers.get("Authorization"));
        return Response.json({ items: [], page: 0, size: 20, totalCount: 0 });
      },
    },
    { usera: { wait: lateA.promise } },
  );
  const first = signInIssuer("usera", "test-password1");

  // when
  const second = signInIssuer("userb", "test-password1");
  lateA.resolve();
  await Promise.all([first, second]);
  await companies();

  // then
  assert.deepEqual(seen, ["Bearer test-userb"]);
});

test("같은 세션 요청의 401은 세션을 끝내되 서버의 오류 코드를 그대로 돌려준다", async (t) => {
  // given
  fakeIssuerServer(t, {
    "GET /companies": () =>
      Response.json(
        { code: "AUTH-005", detail: "토큰이 만료되었습니다." },
        {
          status: 401,
          headers: { "Content-Type": "application/problem+json" },
        },
      ),
  });
  await signInIssuer("usera", "test-password1");

  // when
  const result = await companies().catch((error: unknown) => error);

  // then
  assert.ok(result instanceof ApiError);
  assert.equal(result.code, "AUTH-005");
  assert.equal(hasIssuerAccess(), false);
});

test("다른 세션에서 시작한 요청의 401은 AUTH_REQUIRED로 바꾸고 새 세션을 끝내지 않는다", async (t) => {
  // given
  const respond = Promise.withResolvers<void>();
  fakeIssuerServer(t, {
    "GET /companies": async () => {
      await respond.promise;
      return Response.json(
        { code: "AUTH-004", detail: "사용자를 찾을 수 없습니다." },
        {
          status: 401,
          headers: { "Content-Type": "application/problem+json" },
        },
      );
    },
  });
  await signInIssuer("usera", "test-password1");
  const byA = companies().catch((error: unknown) => error);

  // when
  await signOutIssuer();
  await signInIssuer("userb", "test-password1");
  respond.resolve();
  const result = await byA;

  // then
  assert.ok(result instanceof ApiError);
  assert.equal(result.code, AUTH_REQUIRED);
  assert.equal(hasIssuerAccess(), true);
});

test("가입 응답이 늦게 오는 동안 화면을 떠나면 가입 성공이 로그인 화면으로 옮기지 않는다", async (t) => {
  // given
  const received = Promise.withResolvers<void>();
  const respond = Promise.withResolvers<void>();
  fakeIssuerServer(t, {
    "POST /issuer/auth/register": async () => {
      received.resolve();
      await respond.promise;
      return Response.json({ userId: "1", loginId: "newceo" }, { status: 201 });
    },
  });
  render(
    <MemoryRouter initialEntries={["/signup"]}>
      <Routes>
        <Route
          path="/signup"
          element={
            <>
              <RegisterForm />
              <Link to="/welcome">메인으로</Link>
            </>
          }
        />
        <Route path="/welcome" element={<p>메인 화면</p>} />
        <Route path="/login" element={<p>로그인 화면</p>} />
      </Routes>
      <LocationProbe />
    </MemoryRouter>,
  );
  fireEvent.change(screen.getByLabelText("아이디"), {
    target: { value: "newceo" },
  });
  fireEvent.change(screen.getByLabelText("비밀번호"), {
    target: { value: "testpass1a" },
  });
  fireEvent.change(screen.getByLabelText("비밀번호 확인"), {
    target: { value: "testpass1a" },
  });
  fireEvent.click(screen.getByRole("button", { name: /가입/ }));
  await received.promise;

  // when
  fireEvent.click(screen.getByText("메인으로"));
  await act(async () => {
    respond.resolve();
    await sleep(50);
  });

  // then
  assert.equal(screen.queryByText("로그인 화면") !== null, false);
  assert.equal(
    readLocation(screen.getByTestId("location")).pathname,
    "/welcome",
  );
});
