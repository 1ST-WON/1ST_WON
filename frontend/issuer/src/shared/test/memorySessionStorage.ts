import type { TestContext } from "node:test";

// 테스트 전용. Node 26에서 t.mock.property로 sessionStorage를 바꾸면 되돌릴 때 프로세스가 끝나지 않아 속성 정의를 직접 바꾸고 되돌린다.
export function installMemorySessionStorage(
  t: TestContext,
  entries: [string, string][],
) {
  const store = new Map(entries);
  const original = Object.getOwnPropertyDescriptor(
    globalThis,
    "sessionStorage",
  );
  const storage: Storage = {
    get length() {
      return store.size;
    },
    key: (index) => [...store.keys()][index] ?? null,
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => void store.set(key, value),
    removeItem: (key) => void store.delete(key),
    clear: () => store.clear(),
  };
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: storage,
  });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "sessionStorage", original);
  });
  return store;
}
