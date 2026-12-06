import { createContext, useContext } from "react";

type DemoAuth = {
  hasSimplePassword: boolean;
  setSimplePassword: (code: string) => void;
  matchesSimplePassword: (code: string) => boolean;
};

export const DemoAuthContext = createContext<DemoAuth | null>(null);

export function useDemoAuth() {
  const auth = useContext(DemoAuthContext);
  if (!auth) throw new Error("MTS 데모 로그인 상태를 불러올 수 없어요.");
  return auth;
}
