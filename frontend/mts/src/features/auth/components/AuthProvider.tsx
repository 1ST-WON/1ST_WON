import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { MtsApiError } from "@/shared/api/client";
import { getCurrentUser, login, logout } from "../api/auth";
import { loginWithPasskey } from "../api/passkeys";
import type { LoginInput } from "../api/auth";
import { AuthContext } from "../hooks/useAuth";
import type { Session } from "../hooks/useAuth";

const expiredMessage = "로그인이 만료되었어요. 다시 로그인해 주세요.";

function userQuery(session: Session) {
  return {
    queryKey: ["mts", session.id, "me"],
    queryFn: ({ signal }: { signal: AbortSignal }) =>
      getCurrentUser(session.accessToken, signal),
    retry: false,
    staleTime: Infinity,
  };
}

export default function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const current = useRef<Session | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [sessionNotice, setSessionNotice] = useState("");
  const me = useQuery({
    ...(session ? userQuery(session) : { queryKey: ["mts", "signed-out"] }),
    enabled: session !== null,
  });

  const endSession = useCallback(
    (expected: Session, notice = "") => {
      if (current.current !== expected) return;
      current.current = null;
      setSession(null);
      setSessionNotice(notice);
      queryClient.removeQueries({ queryKey: ["mts", expected.id] });
    },
    [queryClient],
  );

  useEffect(() => {
    if (!session) return;
    const expires = Date.parse(session.expiresAt);
    const checkExpiry = () => {
      if (Date.now() >= expires) endSession(session, expiredMessage);
    };
    const timeout = setTimeout(checkExpiry, Math.max(0, expires - Date.now()));
    document.addEventListener("visibilitychange", checkExpiry);
    return () => {
      clearTimeout(timeout);
      document.removeEventListener("visibilitychange", checkExpiry);
    };
  }, [session, endSession]);

  async function startSession(token: Omit<Session, "id">) {
    const next = { ...token, id: crypto.randomUUID() };
    const expires = Date.parse(next.expiresAt);
    if (!Number.isFinite(expires) || expires <= Date.now()) {
      throw new MtsApiError(401, "AUTH-005", expiredMessage);
    }
    try {
      await queryClient.fetchQuery(userQuery(next));
    } catch (error) {
      queryClient.removeQueries({ queryKey: ["mts", next.id] });
      throw error;
    }
    current.current = next;
    setSession(next);
    setSessionNotice("");
  }

  async function signIn(input: LoginInput) {
    await startSession(await login(input));
  }

  async function signInWithPasskey() {
    await startSession(await loginWithPasskey());
  }

  async function signOut() {
    if (!session) return;
    try {
      await logout(session.accessToken);
    } catch (error) {
      if (!(error instanceof MtsApiError) || error.status !== 401) throw error;
    } finally {
      endSession(session);
    }
  }

  function handleSessionError(expected: Session, error: unknown) {
    if (!(error instanceof MtsApiError)) return;
    if (error.status === 401) endSession(expected, expiredMessage);
    else if (error.code === "AUTH-002") endSession(expected, error.message);
  }

  return (
    <AuthContext.Provider
      value={{
        session,
        signedIn: session !== null && me.isSuccess,
        sessionNotice,
        signIn,
        signInWithPasskey,
        signOut,
        handleSessionError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
