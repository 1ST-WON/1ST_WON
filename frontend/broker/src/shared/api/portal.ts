import { hasBrokerAccess } from "./browser-auth";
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

export const refreshPortal = portal.notify;

export function usePortalRevision() {
  return useSyncExternalStore(portal.subscribe, portal.getRevision);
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
  if (!hasBrokerAccess())
    throw new PortalRequestError(401, "로그인이 필요합니다.");
  const operations =
    kind === "read"
      ? (await import("./mock-reads")).reads
      : (await import("./mock-actions")).actions;
  if (!Object.hasOwn(operations, name))
    throw new PortalRequestError(404, "요청한 기능이 없습니다.");
  const operation = operations[name as keyof typeof operations] as (
    ...values: unknown[]
  ) => T | Promise<T>;
  return operation(...args);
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
