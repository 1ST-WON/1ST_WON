import { createContext, useContext } from "react";
import type { LoginInput } from "../api/auth";

export type Session = {
  id: string;
  accessToken: string;
  expiresAt: string;
};

type Auth = {
  session: Session | null;
  signedIn: boolean;
  sessionNotice: string;
  signIn: (input: LoginInput) => Promise<void>;
  signInWithPasskey: () => Promise<void>;
  signOut: () => Promise<void>;
  handleSessionError: (session: Session, error: unknown) => void;
};

export const AuthContext = createContext<Auth | null>(null);

export function useAuth() {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error("MTS 로그인 상태를 불러올 수 없어요.");
  return auth;
}
