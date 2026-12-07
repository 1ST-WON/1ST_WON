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
    body: {
      name,
      businessNumber: "1234567890",
      representativeName: "홍길동",
      managerName: "김담당",
      managerPhone: "010-1234-5678",
    },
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
              <Route path="projects/new" element={<p>사업 등록 화면</p>} />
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
  assert.ok(screen.getByText("검토 결과 새로고침"));
  assert.ok(screen.getByText("증권사가 검토하고 있어요"));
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
  assert.ok(screen.getByText("정보 수정 후 다시 신청"));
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

test("승인 대기 게이트에서 승인이 확인되면 자동으로 이동하지 않고 승인 화면과 시작 버튼을 보여 준다", async (t) => {
  // given
  await signIn(t, "testentryf");
  const companyId = await createCompany("대기 기업");
  const location = renderPortal("/projects");
  await screen.findByRole("heading", { name: "승인 대기 중" }, WAIT);

  // when
  decideMockCompany(companyId, "APPROVED");
  fireEvent.click(screen.getByText("검토 결과 새로고침"));

  // then
  await screen.findByRole("heading", { name: "승인이 완료됐어요" }, WAIT);
  assert.ok(screen.getByRole("button", { name: "사업 등록 시작하기 →" }));
  assert.equal(location().pathname, "/projects");
  assert.equal(screen.queryByText(HOME), null);
});

test("승인 화면의 시작 버튼을 누르면 사업 등록으로 가고 게이트는 다시 나타나지 않는다", async (t) => {
  // given
  await signIn(t, "testentryg");
  const companyId = await createCompany("대기 기업");
  const location = renderPortal("/");
  await screen.findByRole("heading", { name: "승인 대기 중" }, WAIT);
  decideMockCompany(companyId, "APPROVED");
  fireEvent.click(screen.getByText("검토 결과 새로고침"));
  const start = await screen.findByRole(
    "button",
    { name: "사업 등록 시작하기 →" },
    WAIT,
  );

  // when
  fireEvent.click(start);

  // then
  await screen.findByText("사업 등록 화면", {}, WAIT);
  assert.equal(location().pathname, "/projects/new");
});

test("반려된 기업은 다시 신청하면 승인 대기 화면으로 바뀐다", async (t) => {
  // given
  await signIn(t, "testentryh");
  decideMockCompany(await createCompany("반려 기업"), "REJECTED", "흐린 증빙");
  renderPortal("/");
  fireEvent.click(await screen.findByText("정보 수정 후 다시 신청", {}, WAIT));

  // then
  await screen.findByRole("heading", { name: "승인 대기 중" }, WAIT);
});

test("기업이 없으면 3단계 표시와 대표자·담당자·연락처 칸, 기업 등록하기 버튼을 보여 준다", async (t) => {
  // given
  await signIn(t, "testentryi");

  // when
  renderPortal("/");

  // then
  await screen.findByRole("button", { name: "기업 등록하기" }, WAIT);
  assert.ok(screen.getByLabelText("대표자 이름"));
  assert.ok(screen.getByLabelText("담당자 이름"));
  assert.ok(screen.getByLabelText("담당자 연락처"));
  const steps = screen.getByRole("list", { name: "진행 단계" });
  assert.match(steps.textContent ?? "", /기업 정보.*증빙 서류.*증권사 검토/);
});

test("승인 대기 화면에서 서류를 첨부하면 서버 목록에 종류와 버전이 보이고 다시 열어도 남아 있다", async (t) => {
  // given
  await signIn(t, "testentryj");
  await createCompany("대기 기업");
  renderPortal("/");
  const input = await screen.findByLabelText("첨부 파일", {}, WAIT);

  // when
  fireEvent.change(input, {
    target: {
      files: [new File(["%PDF-1.4"], "a.pdf", { type: "application/pdf" })],
    },
  });
  fireEvent.click(screen.getByRole("button", { name: "첨부하기" }));

  // then
  await screen.findByText("v0", {}, WAIT);
  assert.ok(screen.getByRole("cell", { name: "사업자등록증" }));
  cleanup();
  queryClient.clear();
  renderPortal("/");
  await screen.findByText("v0", {}, WAIT);
});
