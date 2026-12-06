import "@/shared/test/dom";
import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Outlet, Route, Routes } from "react-router-dom";
import { RequireAuth } from "@/features/auth/components/RouteGuards";
import CompaniesPage from "@/pages/CompaniesPage";
import { mockFetch } from "@/shared/api/mock-auth";
import { decideMockCompany } from "@/shared/api/mock-issuer";
import {
  issuerApi,
  registerIssuer,
  signInIssuer,
} from "@/shared/api/browser-auth";
import { queryClient } from "@/shared/api/session";
import { LocationProbe, readLocation } from "@/shared/test/LocationProbe";
import { CompanyGate } from "./CompanyGate";

const WAIT = { timeout: 8000 };
const HOME = "업무 홈";

async function signIn(t: TestContext, loginId: string) {
  t.mock.method(globalThis, "fetch", (request: Request) => mockFetch(request));
  t.after(() => {
    cleanup();
    queryClient.clear();
  });
  await registerIssuer(loginId, "testpass1a");
  await signInIssuer(loginId, "testpass1a");
}

async function createCompany(name: string) {
  const { data } = await issuerApi.POST("/api/v1/companies", {
    params: { header: { "Idempotency-Key": crypto.randomUUID() } },
    body: { name, businessNumber: "1234567890" },
  });
  return data!.companyId;
}

function renderPortal(path: string) {
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route element={<RequireAuth />}>
            <Route
              element={
                <CompanyGate>
                  <Outlet />
                </CompanyGate>
              }
            >
              <Route path="companies" element={<CompaniesPage />} />
              <Route index element={<p>{HOME}</p>} />
              <Route path="projects" element={<p>사업 목록</p>} />
            </Route>
          </Route>
        </Routes>
        <LocationProbe />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return () => readLocation(screen.getByTestId("location"));
}

test("소속 기업이 없으면 사이드바 없는 기업 등록 화면을 보여 준다", async (t) => {
  // given
  await signIn(t, "testentrya");

  // when
  const location = renderPortal("/");

  // then
  await screen.findByRole("heading", { name: "기업 등록" }, WAIT);
  assert.equal(location().pathname, "/");
  assert.equal(screen.queryByText(HOME), null);
});

test("하나뿐인 기업이 승인 대기면 승인 대기 게이트를 보여 주고 실제 모드에는 시연 승인 버튼이 없다", async (t) => {
  // given
  await signIn(t, "testentryb");
  await createCompany("대기 기업");

  // when
  renderPortal("/");

  // then
  await screen.findByRole("heading", { name: "승인 대기 중" }, WAIT);
  assert.ok(screen.getByText("승인 상태 확인"));
  assert.equal(screen.queryByText(HOME), null);
  assert.equal(screen.queryByText(/증권사 승인 시뮬레이션/), null);
});

test("하나뿐인 기업이 반려면 반려 사유와 재신청을 게이트에서 보여 준다", async (t) => {
  // given
  await signIn(t, "testentryc");
  decideMockCompany(await createCompany("반려 기업"), "REJECTED", "흐린 증빙");

  // when
  renderPortal("/");

  // then
  await screen.findByRole(
    "heading",
    { name: "기업 등록이 반려되었어요" },
    WAIT,
  );
  await screen.findByText(/흐린 증빙/, {}, WAIT);
  assert.ok(screen.getByText("승인 재신청"));
  assert.equal(screen.queryByText(HOME), null);
});

test("하나뿐인 기업이 승인이면 홈으로 들어간다", async (t) => {
  // given
  await signIn(t, "testentryd");
  decideMockCompany(await createCompany("승인 기업"), "APPROVED");

  // when
  const location = renderPortal("/");

  // then
  await screen.findByText(HOME, {}, WAIT);
  assert.equal(location().pathname, "/");
});

test("기업이 여럿이면 기업 선택으로 보내고 승인 전 기업을 고르면 게이트를 보여 준다", async (t) => {
  // given
  await signIn(t, "testentrye");
  decideMockCompany(await createCompany("승인 기업"), "APPROVED");
  await createCompany("대기 기업");
  const location = renderPortal("/");
  await waitFor(() => assert.equal(location().pathname, "/companies"), WAIT);

  // when
  fireEvent.click(await screen.findByText("대기 기업 선택", {}, WAIT));

  // then
  await screen.findByRole("heading", { name: "승인 대기 중" }, WAIT);
  assert.equal(location().pathname, "/");
  assert.equal(screen.queryByText(HOME), null);
});

test("승인 대기 게이트에서 승인이 확인되면 원래 주소가 아니라 홈으로 간다", async (t) => {
  // given
  await signIn(t, "testentryf");
  const companyId = await createCompany("대기 기업");
  const location = renderPortal("/projects");
  await screen.findByRole("heading", { name: "승인 대기 중" }, WAIT);
  const pendingTexts = screen.queryAllByText(/^승인 대기$/).length;

  // when
  decideMockCompany(companyId, "APPROVED");
  fireEvent.click(screen.getByText("승인 상태 확인"));

  // then
  await screen.findByText(HOME, {}, WAIT);
  assert.equal(location().pathname, "/");
  assert.equal(screen.queryByText("사업 목록"), null);
  assert.equal(pendingTexts, 1);
});
