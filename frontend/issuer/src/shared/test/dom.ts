import { JSDOM } from "jsdom";

// 테스트 전용. 컴포넌트를 실제로 렌더하려고 jsdom의 window를 전역에 건다.
// fetch·Request·FormData·File·sessionStorage처럼 Node에 이미 있는 것은 Node 것을 그대로 둔다(테스트의 가짜 서버가 Node Request를 읽는다).
const dom = new JSDOM("<!doctype html><html><body></body></html>", {
  url: "http://localhost:3001/issuer/",
  pretendToBeVisual: true,
});
const view = dom.window as unknown as Record<string, unknown>;
for (const key of Object.getOwnPropertyNames(view)) {
  if (key in globalThis) continue;
  Object.defineProperty(globalThis, key, {
    configurable: true,
    get: () => view[key],
  });
}
for (const [key, value] of Object.entries({
  window: dom.window,
  document: dom.window.document,
  navigator: dom.window.navigator,
  IS_REACT_ACT_ENVIRONMENT: true,
})) {
  Object.defineProperty(globalThis, key, {
    configurable: true,
    writable: true,
    value,
  });
}

// 앱은 상대 주소(/issuer/api/...)로 요청하는데 Node의 Request는 절대 주소만 받아 브라우저 주소를 기준으로 맞춘다.
const NodeRequest = globalThis.Request;
globalThis.Request = class extends NodeRequest {
  constructor(input: RequestInfo | URL, init?: RequestInit) {
    super(
      typeof input === "string"
        ? new URL(input, dom.window.location.href)
        : input,
      init,
    );
  }
} as typeof Request;
