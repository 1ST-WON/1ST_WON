import { createContext, useContext } from "react";

export const demoUsername = "demo";
export const demoPassword = "1stwon@";
export const demoName = "한우리";

type DemoAuth = {
  signedIn: boolean;
  setSignedIn: (signedIn: boolean) => void;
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
