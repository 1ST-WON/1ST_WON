import { AsyncLocalStorage } from "node:async_hooks";

export const requestSession = new AsyncLocalStorage<string | undefined>();
