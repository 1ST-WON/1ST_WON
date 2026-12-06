import "@/shared/test/dom";
import assert from "node:assert/strict";
import { test } from "node:test";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { mockFetch } from "@/shared/api/mock-auth";
import {
  registerIssuer,
  signInIssuer,
  signOutIssuer,
} from "@/shared/api/browser-auth";
import { LocationProbe, readLocation } from "@/shared/test/LocationProbe";
import { GuestOnly, RequireAuth } from "./RouteGuards";

const WAIT = { timeout: 5000 };

test("로그인 전에 연 보호 경로만 로그인 뒤 돌아가고, 로그아웃하면 다음 사용자는 이전 화면으로 가지 않는다", async (t) => {
  // given
  t.mock.method(globalThis, "fetch", (request: Request) => mockFetch(request));
  t.after(cleanup);
  await registerIssuer("testguarda", "testpass1a");
  await registerIssuer("testguardb", "testpass1b");
  render(
    <MemoryRouter initialEntries={["/projects/project-a"]}>
      <Routes>
        <Route element={<GuestOnly />}>
          <Route path="/login" element={<p>로그인 화면</p>} />
        </Route>
        <Route element={<RequireAuth />}>
          <Route path="/" element={<p>홈 화면</p>} />
          <Route path="/projects/:pid" element={<p>사업 상세</p>} />
        </Route>
      </Routes>
      <LocationProbe />
    </MemoryRouter>,
  );
  const location = () => readLocation(screen.getByTestId("location"));
  const anonymous = location();
  await act(() => signInIssuer("testguarda", "testpass1a"));
  await waitFor(() => screen.getByText("사업 상세"), WAIT);

  // when
  await act(() => signOutIssuer());
  const afterLogout = location();
  await act(() => signInIssuer("testguardb", "testpass1b"));
  await waitFor(() => screen.getByText("홈 화면"), WAIT);

  // then
  assert.equal(anonymous.pathname, "/login");
  assert.equal(anonymous.state?.from?.pathname, "/projects/project-a");
  assert.deepEqual(afterLogout, { pathname: "/login", state: null });
  assert.equal(location().pathname, "/");
});
