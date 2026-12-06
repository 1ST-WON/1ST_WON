import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import type { ReactNode } from "react";
import { useAuth } from "@/features/auth/hooks/useAuth";
import type { Session } from "@/features/auth/hooks/useAuth";
import { requestMessage } from "@/shared/api/client";
import { getAccount, openAccount } from "../api/account";

const accountLabels = {
  PENDING: "계좌 개설 대기",
  ACTIVE: "계좌 이용 가능",
  SUSPENDED: "계좌 이용 정지",
  CLOSED: "계좌 폐쇄",
};

export default function AccountStatus({ children }: { children?: ReactNode }) {
  const { session } = useAuth();
  if (!session) return null;
  return (
    <InvestorAccount key={session.id} session={session}>
      {children}
    </InvestorAccount>
  );
}

function InvestorAccount({
  session,
  children,
}: {
  session: Session;
  children?: ReactNode;
}) {
  const { handleSessionError } = useAuth();
  const queryClient = useQueryClient();
  const queryKey = ["mts", session.id, "account"];
  const [idempotencyKey, setIdempotencyKey] = useState(() =>
    crypto.randomUUID(),
  );
  const submitting = useRef(false);
  const account = useQuery({
    queryKey,
    queryFn: async ({ signal }) => {
      try {
        return await getAccount(session.accessToken, signal);
      } catch (error) {
        handleSessionError(session, error);
        throw error;
      }
    },
    retry: false,
  });
  const opening = useMutation({
    mutationFn: () => openAccount(session.accessToken, idempotencyKey),
    onError: (error) => handleSessionError(session, error),
    onSuccess: (result) => {
      if (!queryClient.getQueryState(queryKey)) return;
      queryClient.setQueryData(queryKey, result);
      setIdempotencyKey(crypto.randomUUID());
    },
    onSettled: () => {
      submitting.current = false;
    },
  });

  if (account.data?.status === "ACTIVE" && children) return children;

  return (
    <section className="auth-group" aria-label="모의 증권계좌">
      <h2>모의 증권계좌</h2>
      {account.isPending ? (
        <p role="status">계좌를 확인하고 있어요.</p>
      ) : account.isError ? (
        <>
          <p role="alert" className="auth-error">
            {requestMessage(account.error)}
          </p>
          <button
            className="auth-secondary"
            onClick={() => void account.refetch()}
          >
            계좌 다시 조회
          </button>
        </>
      ) : account.data === null ? (
        <>
          <p>아직 개설된 계좌가 없어요.</p>
          <button
            className="auth-primary"
            disabled={opening.isPending}
            onClick={() => {
              if (submitting.current) return;
              submitting.current = true;
              opening.mutate();
            }}
          >
            {opening.isPending ? "계좌 개설 중…" : "모의 증권계좌 개설하기"}
          </button>
          {opening.isError && (
            <p role="alert" className="auth-error">
              {requestMessage(opening.error)}
            </p>
          )}
        </>
      ) : (
        <>
          <p role="status">
            <strong>{accountLabels[account.data.status]}</strong>
          </p>
          <p>
            청약 {account.data.subscriptionEnabled ? "가능" : "불가"} · 거래{" "}
            {account.data.tradingEnabled ? "가능" : "불가"}
          </p>
          {account.data.status === "PENDING" && (
            <button
              className="auth-secondary"
              disabled={account.isFetching}
              onClick={() => void account.refetch()}
            >
              개설 상태 다시 확인
            </button>
          )}
        </>
      )}
    </section>
  );
}
