import "@/shared/test/dom";
import assert from "node:assert/strict";
import { test } from "node:test";
import { act, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { GuestOnly, RequireAuth } from "@/features/auth/components/RouteGuards";
import { fakeIssuerServer } from "@/shared/test/fakeIssuerServer";
import { LocationProbe, readLocation } from "@/shared/test/LocationProbe";
import {
  issuerApi,
  restoreIssuerAccess,
  SIGNED_IN_BEFORE_KEY,
  signInIssuer,
} from "./browser-auth";
import { toApiError } from "./errors";

const WAIT = { timeout: 5000 };
const LATER = "2099-01-01T00:00:00Z";
const expired = () =>
  Response.json(
    { code: "AUTH-005", detail: "토큰이 만료되었습니다." },
    { status: 401, headers: { "Content-Type": "application/problem+json" } },
  );
const emptyPage = () =>
  Response.json({ items: [], page: 0, size: 20, totalCount: 0 });

async function companies() {
  const { data, error, response } = await issuerApi.GET("/api/v1/companies");
  if (!data) throw toApiError(response, error);
  return data;
}

function renderApp(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<GuestOnly />}>
          <Route path="/login" element={<p>로그인 화면</p>} />
        </Route>
        <Route element={<RequireAuth />}>
          <Route path="/projects/:pid" element={<p>사업 상세</p>} />
        </Route>
      </Routes>
      <LocationProbe />
    </MemoryRouter>,
  );
  return () => readLocation(screen.getByTestId("location"));
}

// 이 파일은 새 프로세스에서 돈다. 메모리 토큰이 없는 상태는 새로고침 직후와 같다. 앞 두 테스트는 순서대로 그 상태를 쓴다.
// 앱(main.tsx)처럼 화면을 그리기 전에 되살리기를 시작한다.
test("새로고침 뒤 refresh가 거절되면 로그인 화면으로 간다", async (t) => {
  // given
  fakeIssuerServer(t, {
    "POST /issuer/auth/refresh": () =>
      Response.json({ code: "AUTH-004" }, { status: 401 }),
  });
  sessionStorage.setItem(SIGNED_IN_BEFORE_KEY, "true");

  // when
  const restoring = restoreIssuerAccess();
  const location = renderApp("/projects/project-a");
  const restored = await act(() => restoring);

  // then
  assert.equal(restored, false);
  await waitFor(() => screen.getByText("로그인 화면"), WAIT);
  assert.equal(location().pathname, "/login");
});

test("새로고침 뒤 refresh 쿠키로 로그인을 되살리고 보던 주소에 머문다", async (t) => {
  // given
  const headers: (string | null)[] = [];
  fakeIssuerServer(t, {
    "POST /issuer/auth/refresh": (request) => {
      headers.push(request.headers.get("X-Issuer-Auth"));
      return Response.json({ accessToken: "restored", expiresAt: LATER });
    },
  });
  sessionStorage.setItem(SIGNED_IN_BEFORE_KEY, "true");

  // when
  const restoring = restoreIssuerAccess();
  const location = renderApp("/projects/project-a");
  const restored = await act(() => restoring);

  // then
  assert.equal(restored, true);
  await waitFor(() => screen.getByText("사업 상세"), WAIT);
  assert.equal(location().pathname, "/projects/project-a");
  assert.deepEqual(headers, ["browser"]);
  assert.equal(
    Object.keys(sessionStorage).some((key) =>
      (sessionStorage.getItem(key) ?? "").includes("restored"),
    ),
    false,
  );
});

test("401을 받으면 refresh를 한 번 하고 원래 요청을 새 토큰으로 한 번 다시 보낸다", async (t) => {
  // given
  const seen: (string | null)[] = [];
  let refreshes = 0;
  fakeIssuerServer(t, {
    "POST /issuer/auth/refresh": () => {
      refreshes++;
      return Response.json({ accessToken: "renewed", expiresAt: LATER });
    },
    "GET /companies": (request) => {
      const auth = request.headers.get("Authorization");
      seen.push(auth);
      return auth === "Bearer renewed" ? emptyPage() : expired();
    },
  });
  await signInIssuer("usera", "test-password1");

  // when
  const result = await companies();

  // then
  assert.equal(result.totalCount, 0);
  assert.equal(refreshes, 1);
  assert.deepEqual(seen, ["Bearer test-usera", "Bearer renewed"]);
});

test("여러 요청이 동시에 401을 받아도 refresh는 한 번만 보낸다", async (t) => {
  // given
  let refreshes = 0;
  fakeIssuerServer(t, {
    "POST /issuer/auth/refresh": async () => {
      refreshes++;
      await new Promise((resolve) => setTimeout(resolve, 50));
      return Response.json({ accessToken: "shared", expiresAt: LATER });
    },
    "GET /companies": (request) =>
      request.headers.get("Authorization") === "Bearer shared"
        ? emptyPage()
        : expired(),
  });
  await signInIssuer("userb", "test-password1");

  // when
  const results = await Promise.all([companies(), companies(), companies()]);

  // then
  assert.equal(results.length, 3);
  assert.equal(refreshes, 1);
});
