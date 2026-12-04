import { decodePortalJson, encodePortalJson } from "./portal-json";
import { useSyncExternalStore } from "react";

function revisionStore() {
  const listeners = new Set<() => void>();
  let revision = 0;
  return {
    notify() {
      revision++;
      for (const listener of listeners) listener();
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getRevision: () => revision,
  };
}

const portal = revisionStore();
const session = revisionStore();

export const refreshPortal = portal.notify;

export function usePortalRevision() {
  return useSyncExternalStore(portal.subscribe, portal.getRevision);
}

export function useSessionRevision() {
  return useSyncExternalStore(session.subscribe, session.getRevision);
}

export class PortalRequestError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

type Operation = (...args: never[]) => unknown;

async function request<T>(
  kind: "read" | "action",
  name: string,
  args: unknown[],
): Promise<T> {
  const body = new FormData();
  const values = args.map((arg, index) => {
    if (!(arg instanceof FormData)) return { value: arg };
    for (const [key, value] of arg) body.append(`arg${index}:${key}`, value);
    return { form: index };
  });
  body.set("payload", encodePortalJson({ name, args: values }));
  const response = await fetch(`/api/portal/${kind}`, { method: "POST", body });
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    if (response.status === 401) session.notify();
    throw new PortalRequestError(
      response.status,
      error?.detail ?? "포털 요청을 처리하지 못했습니다.",
    );
  }
  return decodePortalJson(await response.text()).value;
}

export function read<T extends Operation>(
  name: string,
  ...args: Parameters<T>
): Promise<Awaited<ReturnType<T>>> {
  return request("read", name, args);
}

export function mutate<T extends Operation>(name: string) {
  return async (...args: Parameters<T>): Promise<Awaited<ReturnType<T>>> => {
    const result = await request<Awaited<ReturnType<T>>>("action", name, args);
    refreshPortal();
    return result;
  };
}
