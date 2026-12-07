import http from "k6/http";
import { check, sleep } from "k6";
import exec from "k6/execution";
import { Counter } from "k6/metrics";

const BASE_URL = (__ENV.BASE_URL || "http://host.docker.internal:8083").replace(
  /\/+$/,
  "",
);
const SCENARIO = __ENV.SCENARIO || "baseline";
const USERS = positive("USERS", SCENARIO === "baseline" ? 300 : 1000);
const PASSWORD = __ENV.LOAD_PASSWORD || "password1";
const QUANTITY = __ENV.QUANTITY || "1";
const INCLUDE_PDF = __ENV.INCLUDE_PDF === "true";
const THINK = __ENV.THINK !== "false";
const RAMP_STAGE = __ENV.RAMP_STAGE || "2m";
const RAMP_RATES = (__ENV.RAMP_RATES || "2,5,10,20,40,80")
  .split(",")
  .map(Number);
const LOGIN_BATCH = 20;
const RETRIES_AFTER_503 = 2;

// 업무 규칙에 따른 거절이다. 정상 시드에서는 0건이어야 하지만 서버 오류와 섞이지 않게 오류율에서 뺀다.
const NORMAL_REJECTIONS = new Set([
  "OFFER-002",
  "OFFER-003",
  "OFFER-004",
  "COMMON-007",
  "COMMON-003",
]);
const EXPECTED = http.expectedStatuses(
  { min: 200, max: 299 },
  401,
  403,
  409,
  422,
);

const subscriptionOk = new Counter("subscription_ok");
const subscriptionRejected = new Counter("subscription_rejected");
const subscriptionError = new Counter("subscription_error");
const applyRecoveredAfter503 = new Counter("apply_503_then_success");
const unresolvedAfter503 = new Counter("unresolved_503");
const relogins = new Counter("relogin");

const tokens = {};

export const options = {
  setupTimeout: __ENV.SETUP_TIMEOUT || "10m",
  summaryTrendStats: ["avg", "min", "med", "p(90)", "p(95)", "p(99)", "max"],
  scenarios:
    SCENARIO === "baseline"
      ? {
          baseline: {
            executor: "shared-iterations",
            vus: USERS,
            iterations: USERS,
            maxDuration: "5m",
          },
        }
      : {
          ramp: {
            executor: "ramping-arrival-rate",
            startRate: RAMP_RATES[0],
            timeUnit: "1s",
            preAllocatedVUs: positive("PRE_VUS", 100),
            maxVUs: positive("MAX_VUS", 1000),
            stages: RAMP_RATES.flatMap((rate) => [
              { target: rate, duration: "5s" },
              { target: rate, duration: RAMP_STAGE },
            ]),
          },
        },
  thresholds: SCENARIO === "baseline" ? baselineThresholds() : rampThresholds(),
};

function baselineThresholds() {
  return {
    "http_req_failed{flow:main}": ["rate<0.01"],
    "http_req_duration{step:apply}": ["p(95)<1000", "p(99)<2000"],
    "http_req_duration{step:ack}": ["p(95)<1000"],
    "http_req_duration{step:list}": ["p(95)<500"],
    "http_req_duration{step:detail}": ["p(95)<500"],
    "http_req_duration{step:mine}": ["p(95)<500"],
    subscription_ok: [`count>=${USERS}`],
    subscription_rejected: ["count==0"],
    subscription_error: ["count==0"],
    unresolved_503: ["count==0"],
    apply_503_then_success: ["count>=0"],
    checks: ["rate==1"],
  };
}

function rampThresholds() {
  return {
    "http_req_failed{flow:main}": [
      { threshold: "rate<0.05", abortOnFail: true, delayAbortEval: "30s" },
    ],
    "http_req_duration{step:apply}": [
      { threshold: "p(95)<3000", abortOnFail: true, delayAbortEval: "30s" },
      "p(99)<5000",
    ],
    subscription_rejected: ["count==0"],
    subscription_error: ["count==0"],
    unresolved_503: ["count==0"],
    apply_503_then_success: ["count>=0"],
  };
}

function positive(name, fallback) {
  const value = __ENV[name] === undefined ? fallback : Number(__ENV[name]);
  if (!Number.isInteger(value) || value < 1)
    throw new Error(`${name} must be a positive integer`);
  return value;
}

function loginId(index) {
  return `load223_${String(index + 1).padStart(5, "0")}`;
}

function jsonField(res, field) {
  try {
    return res.json(field);
  } catch (_) {
    return undefined;
  }
}

function loginRequest(index) {
  return [
    "POST",
    `${BASE_URL}/api/v1/mts/auth/login`,
    JSON.stringify({ loginId: loginId(index), password: PASSWORD }),
    {
      headers: { "Content-Type": "application/json" },
      tags: { step: "login", flow: "setup" },
    },
  ];
}

export function setup() {
  const users = [];
  for (let start = 0; start < USERS; start += LOGIN_BATCH) {
    const indexes = [];
    for (let i = start; i < Math.min(start + LOGIN_BATCH, USERS); i++)
      indexes.push(i);
    const logins = http.batch(indexes.map(loginRequest));
    logins.forEach((res, j) => {
      const token = jsonField(res, "accessToken");
      if (res.status !== 200 || !token) {
        throw new Error(
          `setup 로그인 실패: ${loginId(indexes[j])} status=${res.status}`,
        );
      }
      users.push({ index: indexes[j], token });
    });
  }

  for (let start = 0; start < users.length; start += LOGIN_BATCH) {
    const slice = users.slice(start, start + LOGIN_BATCH);
    const accounts = http.batch(
      slice.map((user) => [
        "GET",
        `${BASE_URL}/api/v1/accounts`,
        null,
        {
          headers: { Authorization: `Bearer ${user.token}` },
          tags: { step: "account", flow: "setup" },
        },
      ]),
    );
    accounts.forEach((res, j) => {
      const ready =
        res.status === 200 &&
        jsonField(res, "status") === "ACTIVE" &&
        jsonField(res, "subscriptionEnabled") === true;
      if (!ready) {
        throw new Error(
          `setup 계좌 확인 실패: ${loginId(slice[j].index)} status=${res.status}`,
        );
      }
      slice[j].accountId = jsonField(res, "accountId");
    });
  }

  const offerings = http.get(
    `${BASE_URL}/api/v1/offerings?status=PUBLISHED&size=100`,
    {
      headers: { Authorization: `Bearer ${users[0].token}` },
      tags: { step: "offering", flow: "setup" },
    },
  );
  const now = Date.now();
  const offering = (jsonField(offerings, "items") || []).find(
    (item) =>
      item.title.startsWith("[LOAD223]") &&
      Date.parse(item.opensAt) <= now &&
      now < Date.parse(item.closesAt),
  );
  if (!offering) {
    throw new Error(
      "청약 기간 안의 [LOAD223] 공모가 없습니다. pnpm db:load:open 을 실행하세요.",
    );
  }
  return { users, offeringId: offering.offeringId };
}

function requestId() {
  return `k6-${exec.vu.idInTest}-${exec.vu.iterationInInstance}`;
}

function relogin(user) {
  relogins.add(1);
  const [method, url, body, params] = loginRequest(user.index);
  params.tags = { step: "login", flow: "auth" };
  params.headers["X-Request-Id"] = requestId();
  const res = http.request(method, url, body, params);
  const token = jsonField(res, "accessToken");
  if (res.status !== 200 || !token) return false;
  tokens[user.index] = token;
  return true;
}

function call(user, method, path, body, step, key, responseType) {
  const send = () => {
    const headers = {
      Authorization: `Bearer ${tokens[user.index] || user.token}`,
      "X-Request-Id": requestId(),
    };
    if (body) headers["Content-Type"] = "application/json";
    if (key) headers["Idempotency-Key"] = key;
    return http.request(
      method,
      `${BASE_URL}${path}`,
      body ? JSON.stringify(body) : null,
      {
        headers,
        tags: { step, flow: "main", name: step },
        responseCallback: EXPECTED,
        responseType: responseType || "text",
      },
    );
  };
  let res = send();
  if (res.status === 401 && relogin(user)) res = send();
  return res;
}

// 503은 Broker가 처리를 끝냈는데 응답만 늦은 것일 수 있어, 같은 멱등 키로 다시 물어 실제 결과를 확정한다.
function postWithRecovery(user, path, body, step) {
  const key = crypto.randomUUID();
  const first = call(user, "POST", path, body, step, key);
  if (first.status !== 503) return first;
  for (let attempt = 0; attempt < RETRIES_AFTER_503; attempt++) {
    sleep(1);
    const retry = call(user, "POST", path, body, `${step}_retry`, key);
    if (retry.status !== 503) {
      if (step === "apply" && retry.status === 201)
        applyRecoveredAfter503.add(1);
      return retry;
    }
  }
  unresolvedAfter503.add(1, { step });
  return first;
}

function classify(res, step, okStatus) {
  const code = jsonField(res, "code") || "NONE";
  if (res.status === okStatus) return { ok: true };
  if ([403, 409, 422].includes(res.status) && NORMAL_REJECTIONS.has(code)) {
    subscriptionRejected.add(1, { step, code });
    return { ok: false, rejected: true };
  }
  subscriptionError.add(1, { step, status: String(res.status), code });
  return { ok: false, rejected: false };
}

function think() {
  if (THINK) sleep(1 + Math.random() * 2);
}

export default function (data) {
  const index = exec.scenario.iterationInTest % data.users.length;
  const user = data.users[index];
  const offeringId = data.offeringId;

  const list = call(
    user,
    "GET",
    "/api/v1/offerings?status=PUBLISHED&size=20",
    null,
    "list",
  );
  check(list, { "MTS-003 200": (r) => r.status === 200 });
  think();

  const detail = call(
    user,
    "GET",
    `/api/v1/offerings/${offeringId}`,
    null,
    "detail",
  );
  const disclosureVersion = jsonField(detail, "disclosureVersion");
  if (
    !check(detail, {
      "MTS-004 200": (r) =>
        r.status === 200 && Number.isInteger(disclosureVersion),
    })
  ) {
    subscriptionError.add(1, {
      step: "detail",
      status: String(detail.status),
      code: jsonField(detail, "code") || "NONE",
    });
    return;
  }

  if (INCLUDE_PDF) {
    const pdf = call(
      user,
      "GET",
      `/api/v1/offerings/${offeringId}/disclosure`,
      null,
      "pdf",
      null,
      "none",
    );
    check(pdf, { "투자설명서 PDF 200": (r) => r.status === 200 });
  }
  think();

  const ack = postWithRecovery(
    user,
    `/api/v1/offerings/${offeringId}/disclosure-acknowledgments`,
    { accountId: user.accountId, disclosureVersion },
    "ack",
  );
  const ackResult = classify(ack, "ack", 201);
  const reasons = ackResult.ok ? jsonField(ack, "reasonCodes") || [] : [];
  const eligible = ackResult.ok && jsonField(ack, "eligible") === true;
  if (ackResult.ok && !eligible) {
    reasons.forEach((code) =>
      subscriptionRejected.add(1, { step: "ack", code }),
    );
  }
  check(ack, {
    "MTS-005 정상 거절 없음": () =>
      ackResult.ok ? eligible : !ackResult.rejected,
    "MTS-005 201": () => ackResult.ok,
  });
  if (!eligible) return;
  think();

  const apply = postWithRecovery(
    user,
    `/api/v1/offerings/${offeringId}/subscriptions`,
    {
      accountId: user.accountId,
      quantity: QUANTITY,
      acknowledgmentId: jsonField(ack, "acknowledgmentId"),
    },
    "apply",
  );
  const applyResult = classify(apply, "apply", 201);
  check(apply, {
    "MTS-006 정상 거절 없음": () => !applyResult.rejected,
    "MTS-006 201": () => applyResult.ok,
  });
  if (!applyResult.ok) return;
  subscriptionOk.add(1);
  const subscriptionId = jsonField(apply, "subscriptionId");
  think();

  const mine = call(
    user,
    "GET",
    `/api/v1/subscriptions?offeringId=${offeringId}&size=20`,
    null,
    "mine",
  );
  check(mine, {
    "MTS-007 200": (r) => r.status === 200,
    "MTS-007 방금 청약 포함": () =>
      (jsonField(mine, "items") || []).some(
        (item) => item.subscriptionId === subscriptionId,
      ),
  });
}
