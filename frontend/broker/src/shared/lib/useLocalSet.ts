import { useCallback, useSyncExternalStore } from "react";

// 문자열 집합을 이 브라우저(localStorage)에 저장하고 읽는다. 같은 키를 쓰는 화면끼리는 변경 이벤트로 서로 알려 준다.
// 저장이 막힌 브라우저에서는 화면을 다시 열면 초기 상태로 돌아온다.
const EMPTY: ReadonlySet<string> = new Set();

interface Cache {
  raw: string | null;
  set: ReadonlySet<string>;
}
const caches = new Map<string, Cache>();

function read(key: string): ReadonlySet<string> {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(key);
  } catch {
    raw = null;
  }
  const cached = caches.get(key);
  if (cached && cached.raw === raw) return cached.set;
  let set: ReadonlySet<string> = EMPTY;
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (Array.isArray(parsed))
      set = new Set(
        parsed.filter((item): item is string => typeof item === "string"),
      );
  } catch {
    set = EMPTY;
  }
  caches.set(key, { raw, set });
  return set;
}

export function useLocalSet(key: string): {
  values: ReadonlySet<string>;
  toggle: (value: string) => void;
  add: (values: string[]) => void;
} {
  const eventName = `local-set:${key}`;
  const subscribe = useCallback(
    (onChange: () => void) => {
      window.addEventListener(eventName, onChange);
      window.addEventListener("storage", onChange);
      return () => {
        window.removeEventListener(eventName, onChange);
        window.removeEventListener("storage", onChange);
      };
    },
    [eventName],
  );
  const values = useSyncExternalStore(
    subscribe,
    () => read(key),
    () => EMPTY,
  );

  const write = useCallback(
    (next: Set<string>) => {
      try {
        window.localStorage.setItem(key, JSON.stringify([...next]));
      } catch {
        // 저장 실패는 무시한다.
      }
      window.dispatchEvent(new Event(eventName));
    },
    [key, eventName],
  );
  const toggle = useCallback(
    (value: string) => {
      const next = new Set(read(key));
      if (next.has(value)) next.delete(value);
      else next.add(value);
      write(next);
    },
    [key, write],
  );
  const add = useCallback(
    (items: string[]) => {
      const next = new Set(read(key));
      for (const item of items) next.add(item);
      write(next);
    },
    [key, write],
  );
  return { values, toggle, add };
}
