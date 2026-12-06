import "@/shared/test/dom";
import assert from "node:assert/strict";
import { test } from "node:test";
import { act, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { SIGNED_IN_BEFORE_KEY, signInIssuer } from "@/shared/api/browser-auth";
import { fakeIssuerServer } from "@/shared/test/fakeIssuerServer";
import { LocationProbe, readLocation } from "@/shared/test/LocationProbe";
import { GuestOnly, RequireAuth } from "./RouteGuards";

const WAIT = { timeout: 5000 };

// 이 파일은 새 프로세스에서 돈다. 메모리 토큰이 없는 상태는 새로고침 직후와 같다.
test("A가 보호 경로에서 새로고침하면 원래 경로를 남기지 않아 B가 로그인하면 /로 간다", async (t) => {
  // given
  fakeIssuerServer(t, {});
  sessionStorage.setItem(SIGNED_IN_BEFORE_KEY, "true");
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
  const afterReload = readLocation(screen.getByTestId("location"));

  // when
  await act(() => signInIssuer("userb", "test-password1"));
  await waitFor(() => screen.getByText("홈 화면"), WAIT);

  // then
  assert.deepEqual(afterReload, { pathname: "/login", state: null });
  assert.equal(readLocation(screen.getByTestId("location")).pathname, "/");
});
