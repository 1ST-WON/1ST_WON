import "@/shared/test/dom";
import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { signInIssuer, signOutIssuer } from "@/shared/api/browser-auth";
import { queryClient } from "@/shared/api/session";
import { fakeIssuerServer } from "@/shared/test/fakeIssuerServer";
import ContractTab from "./Contract";
import ReviewTab from "./Review";
import type { ProjectDetail } from "./types";

const WAIT = { timeout: 5000 };
const PROJECT_ID = "11111111-1111-4111-8111-111111111111";
const CONTRACT_ID = "22222222-2222-4222-8222-222222222222";
const APPLICATION_ID = "33333333-3333-4333-8333-333333333333";
const REVIEW_ID = "44444444-4444-4444-8444-444444444444";
const CONTRACTS = `GET /projects/${PROJECT_ID}/contracts`;
const ACCEPT = `POST /contracts/${CONTRACT_ID}/acceptances`;

const project = (overrides: Partial<ProjectDetail> = {}): ProjectDetail => ({
  projectId: PROJECT_ID,
  companyId: "company-a",
  name: "A 사업",
  summary: "요약",
  fundingPurpose: "목적",
  businessCost: "400000000",
  status: "APPROVED",
  offeringId: null,
  securityId: null,
  issuanceApplicationId: APPLICATION_ID,
  ...overrides,
});

const contract = (version: number, terms: string | null) => ({
  contractId: CONTRACT_ID,
  version,
  terms,
  status: "PROPOSED",
  acceptedAt: null,
});

const notFound = () =>
  Response.json(
    { code: "COMMON-004", detail: "요청한 정보를 찾을 수 없습니다." },
    { status: 404 },
  );

const problem = (status: number, code: string) =>
  Response.json({ code, detail: `${code} 응답` }, { status });

const accepted = (version: number) =>
  Response.json(contract(version, "조건"), { status: 202 });

function renderTab(detail: ProjectDetail, client = queryClient) {
  render(
    <QueryClientProvider client={client}>
      <ContractTab projectId={PROJECT_ID} project={detail} />
    </QueryClientProvider>,
  );
}

async function confirmAndAccept() {
  const confirm = await screen.findByRole("checkbox", undefined, WAIT);
  if (!(confirm as HTMLInputElement).checked) fireEvent.click(confirm);
  fireEvent.click(screen.getByRole("button", { name: "계약에 동의" }));
}

test("발행 신청 ID가 없으면 신청 폼을, 있고 계약이 없으면 접수됨을, 계약이 있으면 계약을 보여 준다", async (t) => {
  // given
  let current: unknown = null;
  fakeIssuerServer(t, {
    [`GET /projects/${PROJECT_ID}/reviews`]: () =>
      Response.json({
        items: [
          {
            reviewId: REVIEW_ID,
            status: "APPROVED",
            reason: null,
            decidedAt: null,
          },
        ],
        page: 0,
        size: 20,
        totalCount: 1,
      }),
    [CONTRACTS]: () => (current ? Response.json(current) : notFound()),
  });
  await signInIssuer("usera", "test-password1");

  // when
  renderTab(project({ issuanceApplicationId: null }));
  const beforeApply = await screen.findByRole(
    "button",
    { name: "발행 신청" },
    WAIT,
  );
  queryClient.clear();
  renderTab(project());
  const beforeContract = await screen.findByText(
    /발행 신청을 접수했어요/,
    undefined,
    WAIT,
  );
  queryClient.clear();
  current = contract(0, "조건 A");
  renderTab(project());
  const withContract = await screen.findByText("조건 A", undefined, WAIT);

  // then
  assert.ok(beforeApply && beforeContract && withContract);
  assert.ok(screen.getAllByText("동의 대기").length > 0);
});

test("계약 조건이 없으면 동의를 잠그고 조건 등록을 기다린다는 안내를 보여 준다", async (t) => {
  // given
  fakeIssuerServer(t, { [CONTRACTS]: () => Response.json(contract(0, null)) });
  await signInIssuer("usera", "test-password1");

  // when
  renderTab(project());
  const notice = await screen.findByText(
    "증권사가 계약 조건을 등록하면 동의할 수 있어요.",
    undefined,
    WAIT,
  );

  // then
  assert.ok(notice);
  assert.equal(
    (screen.getByRole("button", { name: "계약에 동의" }) as HTMLButtonElement)
      .disabled,
    true,
  );
  assert.equal(
    (screen.getByRole("checkbox") as HTMLInputElement).disabled,
    true,
  );
});

test("네트워크 오류 재시도는 같은 키, COMMON-005로 최신 조건을 다시 확인한 뒤에는 새 키를 쓴다", async (t) => {
  // given
  let latest = contract(0, "조건 A");
  const sent: { key: string | null; version: number }[] = [];
  const replies = [
    () => Promise.reject(new TypeError("network down")),
    () => {
      latest = contract(1, "조건 B");
      return problem(409, "COMMON-005");
    },
    () => accepted(1),
  ];
  fakeIssuerServer(t, {
    [CONTRACTS]: () => Response.json(latest),
    [ACCEPT]: async (request) => {
      const body = (await request.json()) as { version: number };
      sent.push({
        key: request.headers.get("Idempotency-Key"),
        version: body.version,
      });
      return replies[sent.length - 1]();
    },
  });
  await signInIssuer("usera", "test-password1");
  renderTab(project());
  await screen.findByText("조건 A", undefined, WAIT);

  // when
  await confirmAndAccept();
  await screen.findByText(/서버에 연결할 수 없습니다/, undefined, WAIT);
  fireEvent.click(screen.getByRole("button", { name: "계약에 동의" }));
  await screen.findByText("조건 B", undefined, WAIT);
  const changed = screen.getByText(
    "계약 조건이 바뀌었어요. 최신 조건을 다시 확인해 주세요.",
  );
  const lockedAfterConflict = (
    screen.getByRole("button", { name: "계약에 동의" }) as HTMLButtonElement
  ).disabled;
  await confirmAndAccept();
  const received = await screen.findByText(
    /계약 동의를 접수했어요/,
    undefined,
    WAIT,
  );

  // then
  assert.ok(changed && received);
  assert.equal(lockedAfterConflict, true);
  assert.equal(sent.length, 3);
  assert.equal(sent[1].key, sent[0].key);
  assert.notEqual(sent[2].key, sent[1].key);
  assert.deepEqual(
    sent.map((item) => item.version),
    [0, 0, 1],
  );
  assert.equal(screen.getAllByText("접수됨").length > 0, true);
  assert.equal(screen.queryByText("동의 완료"), null);
});

test("COMMON-006이면 이미 처리 중인 요청으로 안내하고 최신 계약을 다시 받은 뒤 다음 요청은 새 키를 쓴다", async (t) => {
  // given
  let contractCalls = 0;
  const keys: (string | null)[] = [];
  fakeIssuerServer(t, {
    [CONTRACTS]: () => {
      contractCalls++;
      return Response.json(contract(0, "조건 A"));
    },
    [ACCEPT]: (request) => {
      keys.push(request.headers.get("Idempotency-Key"));
      return keys.length === 1 ? problem(409, "COMMON-006") : accepted(0);
    },
  });
  await signInIssuer("usera", "test-password1");
  renderTab(project());
  await screen.findByText("조건 A", undefined, WAIT);

  // when
  await confirmAndAccept();
  const notice = await screen.findByText(
    "이미 처리 중인 요청이에요. 최신 상태를 불러왔어요.",
    undefined,
    WAIT,
  );
  const callsAfterNotice = contractCalls;
  fireEvent.click(screen.getByRole("button", { name: "계약에 동의" }));
  await screen.findByText(/계약 동의를 접수했어요/, undefined, WAIT);

  // then
  assert.ok(notice);
  assert.ok(callsAfterNotice >= 2);
  assert.notEqual(keys[1], keys[0]);
});

test("재조회 응답이 늦게 오는 동안 사용자가 바뀌면 그 응답과 이후 재조회를 버린다", async (t) => {
  // given
  let contractCalls = 0;
  const refetchStarted = Promise.withResolvers<void>();
  const slowRefetch = Promise.withResolvers<void>();
  fakeIssuerServer(t, {
    [CONTRACTS]: async () => {
      contractCalls++;
      if (contractCalls === 2) {
        refetchStarted.resolve();
        await slowRefetch.promise;
      }
      return Response.json(contract(0, "조건 A"));
    },
    [ACCEPT]: () => accepted(0),
  });
  await signInIssuer("usera", "test-password1");
  renderTab(project());
  await screen.findByText("조건 A", undefined, WAIT);
  await confirmAndAccept();
  await refetchStarted.promise;

  // when
  await act(async () => {
    await signOutIssuer();
    await signInIssuer("userb", "test-password1");
  });
  slowRefetch.resolve();
  await new Promise((resolve) => setTimeout(resolve, 300));
  const callsBeforeFirstPoll = contractCalls;
  await new Promise((resolve) => setTimeout(resolve, 4_000));

  // then
  assert.equal(screen.queryByText(/계약 동의를 접수했어요/), null);
  assert.equal(contractCalls, callsBeforeFirstPoll);
});

test("접수 뒤 반영을 기다리는 중 사용자가 바뀌면 재조회 타이머를 멈추고 접수 표시를 지운다", async (t) => {
  // given
  let contractCalls = 0;
  fakeIssuerServer(t, {
    [CONTRACTS]: () => {
      contractCalls++;
      return Response.json(contract(0, "조건 A"));
    },
    [ACCEPT]: () => accepted(0),
  });
  await signInIssuer("usera", "test-password1");
  renderTab(project());
  await screen.findByText("조건 A", undefined, WAIT);
  await confirmAndAccept();
  await screen.findByText(/증권사 반영을 확인하고 있어요/, undefined, WAIT);

  // when
  await act(async () => {
    await signOutIssuer();
    await signInIssuer("userb", "test-password1");
  });
  await new Promise((resolve) => setTimeout(resolve, 300));
  const callsAfterSwitch = contractCalls;
  await new Promise((resolve) => setTimeout(resolve, 3_500));

  // then
  assert.equal(contractCalls, callsAfterSwitch);
  assert.equal(screen.queryByText(/계약 동의를 접수했어요/), null);
});

test("접수 뒤 첫 재조회가 503이어도 계약 카드와 재조회를 유지하고 ACCEPTED가 보이면 끝낸다", async (t) => {
  // given
  let contractCalls = 0;
  fakeIssuerServer(t, {
    [CONTRACTS]: () => {
      contractCalls++;
      if (contractCalls === 2) return problem(503, "COMMON-009");
      if (contractCalls >= 3)
        return Response.json({
          ...contract(0, "조건 A"),
          status: "ACCEPTED",
          acceptedAt: "2026-12-06T00:00:00Z",
        });
      return Response.json(contract(0, "조건 A"));
    },
    [ACCEPT]: () => accepted(0),
  });
  await signInIssuer("usera", "test-password1");
  renderTab(project());
  await screen.findByText("조건 A", undefined, WAIT);

  // when
  await confirmAndAccept();
  await waitFor(() => assert.equal(contractCalls, 2), WAIT);
  await new Promise((resolve) => setTimeout(resolve, 100));
  const afterFailure = {
    terms: screen.queryByText("조건 A"),
    waiting: screen.queryByText(/증권사 반영을 확인하고 있어요/),
    broken: screen.queryByText("불러오지 못했어요"),
  };
  const done = await screen.findByText(
    /계약 동의가 반영됐어요/,
    undefined,
    WAIT,
  );

  // then
  assert.ok(afterFailure.terms && afterFailure.waiting);
  assert.equal(afterFailure.broken, null);
  assert.ok(done);
});

async function advance(t: TestContext, totalMs: number) {
  const step = 250;
  for (let elapsed = 0; elapsed < totalMs; elapsed += step) {
    await act(async () => {
      t.mock.timers.tick(step);
      await new Promise((resolve) => setImmediate(resolve));
    });
  }
}

test("접수 뒤 반영이 확인되지 않으면 다섯 번 재조회하고 멈춘 뒤 다시 확인 버튼을 보여 준다", async (t) => {
  // given
  let contractCalls = 0;
  fakeIssuerServer(t, {
    [CONTRACTS]: () => {
      contractCalls++;
      return Response.json(contract(0, "조건 A"));
    },
    [ACCEPT]: () => accepted(0),
  });
  await signInIssuer("usera", "test-password1");
  // 가짜 타이머를 끈 뒤 끝난 조회가 진짜 타이머로 5분짜리 캐시 정리를 예약해 프로세스가 끝나지 않는 것을 막는다.
  const client = new QueryClient({
    defaultOptions: { queries: { gcTime: Infinity, retry: false } },
  });
  renderTab(project(), client);
  await screen.findByText("조건 A", undefined, WAIT);
  fireEvent.click(screen.getByRole("checkbox"));
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: Date.now() });

  // when
  fireEvent.click(screen.getByRole("button", { name: "계약에 동의" }));
  await advance(t, 500);
  const callsAfterAccept = contractCalls;
  const waiting = screen.queryByText(/증권사 반영을 확인하고 있어요/);
  await advance(t, 40_000);
  const gaveUp = screen.queryByText(/아직 반영을 확인하지 못했어요/);
  const retry = screen.queryByRole("button", { name: "다시 확인" });
  const polls = contractCalls - callsAfterAccept;

  // then
  assert.ok(waiting);
  assert.equal(polls, 5);
  assert.ok(gaveUp);
  assert.ok(retry);
});

test("재신청 뒤 사업은 심사 대기인데 최신 심사가 이미 반려면 옛 반려 대신 증권사로 전달 중을 보여 준다", async (t) => {
  // given
  fakeIssuerServer(t, {
    [`GET /projects/${PROJECT_ID}/reviews`]: () =>
      Response.json({
        items: [
          {
            reviewId: REVIEW_ID,
            status: "REJECTED",
            reason: "옛 반려 사유",
            decidedAt: "2026-12-01T00:00:00Z",
          },
        ],
        page: 0,
        size: 20,
        totalCount: 1,
      }),
  });
  await signInIssuer("usera", "test-password1");

  // when
  render(
    <QueryClientProvider client={queryClient}>
      <ReviewTab
        projectId={PROJECT_ID}
        project={project({ status: "SUBMITTED", issuanceApplicationId: null })}
      />
    </QueryClientProvider>,
  );
  const transit = await screen.findByText(
    /증권사로 전달 중이에요/,
    undefined,
    WAIT,
  );

  // then
  assert.ok(transit);
  assert.equal(screen.queryByText("심사 재신청"), null);
  assert.ok(screen.getByText("이전 심사 이력"));
});

test("발행 신청은 숫자를 문자열로 보내고 COMMON-007이면 원인을 단정하지 않고 사업을 다시 불러온다", async (t) => {
  // given
  let body: Record<string, unknown> | null = null;
  fakeIssuerServer(t, {
    [`GET /projects/${PROJECT_ID}/reviews`]: () =>
      Response.json({
        items: [
          {
            reviewId: REVIEW_ID,
            status: "APPROVED",
            reason: null,
            decidedAt: null,
          },
        ],
        page: 0,
        size: 20,
        totalCount: 1,
      }),
    [CONTRACTS]: notFound,
    [`POST /projects/${PROJECT_ID}/issuance-applications`]: async (request) => {
      body = (await request.json()) as Record<string, unknown>;
      return problem(422, "COMMON-007");
    },
  });
  await signInIssuer("usera", "test-password1");
  renderTab(project({ issuanceApplicationId: null }));
  const submit = await screen.findByRole("button", { name: "발행 신청" }, WAIT);
  await waitFor(
    () => assert.equal((submit as HTMLButtonElement).disabled, false),
    WAIT,
  );

  // when
  fireEvent.change(screen.getByLabelText("희망 발행 수량"), {
    target: { value: "0" },
  });
  fireEvent.click(submit);
  const invalid = await screen.findByText(
    "희망 수량은 1좌 이상의 정수로 입력해 주세요.",
    undefined,
    WAIT,
  );
  fireEvent.change(screen.getByLabelText("희망 발행 수량"), {
    target: { value: "10000" },
  });
  fireEvent.change(screen.getByLabelText("희망 좌당 단가"), {
    target: { value: "10000" },
  });
  fireEvent.click(submit);
  const blocked = await screen.findByText(
    "신청할 수 없는 상태예요. 최신 상태를 불러왔어요.",
    undefined,
    WAIT,
  );

  // then
  assert.ok(invalid && blocked);
  assert.deepEqual(body, {
    reviewId: REVIEW_ID,
    desiredQuantity: "10000",
    desiredUnitPrice: "10000",
  });
});

test("마지막 재조회가 끝나지 않아도 접수 20초에 멈추고 다시 확인을 보여 준다", async (t) => {
  // given
  let contractCalls = 0;
  const lastPoll = 6;
  fakeIssuerServer(t, {
    [CONTRACTS]: () => {
      contractCalls++;
      if (contractCalls === lastPoll) return new Promise<Response>(() => {});
      return Response.json(contract(0, "조건 A"));
    },
    [ACCEPT]: () => accepted(0),
  });
  await signInIssuer("usera", "test-password1");
  const client = new QueryClient({
    defaultOptions: { queries: { gcTime: Infinity, retry: false } },
  });
  renderTab(project(), client);
  await screen.findByText("조건 A", undefined, WAIT);
  fireEvent.click(screen.getByRole("checkbox"));
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: Date.now() });

  // when
  fireEvent.click(screen.getByRole("button", { name: "계약에 동의" }));
  await advance(t, 19_500);
  const beforeDeadline = screen.queryByRole("button", { name: "다시 확인" });
  const pollsStarted = contractCalls;
  await advance(t, 1_000);
  const retry = screen.queryByRole("button", { name: "다시 확인" });

  // then
  assert.equal(pollsStarted, lastPoll);
  assert.equal(beforeDeadline, null);
  assert.ok(retry);
  assert.ok(screen.getByText(/아직 반영을 확인하지 못했어요/));
});
