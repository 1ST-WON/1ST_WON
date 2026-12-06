import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import type { ReactNode } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { useAuth } from "@/features/auth/hooks/useAuth";
import type { Session } from "@/features/auth/hooks/useAuth";
import { requestMessage } from "@/shared/api/client";
import { getAccount, openAccount } from "../api/account";

const accountPinSchema = z.string().regex(/^[0-9]{4}$/);

const accountLabels = {
  PENDING: "계좌 개설 대기",
  ACTIVE: "계좌 이용 가능",
  SUSPENDED: "계좌 이용 정지",
  CLOSED: "계좌 폐쇄",
};

type AccountStatusProps = {
  beforeActivation?: ReactNode;
  children?: ReactNode;
};

export default function AccountStatus({
  beforeActivation,
  children,
}: AccountStatusProps) {
  const { session } = useAuth();
  if (!session) return null;
  return (
    <InvestorAccount
      key={session.id}
      session={session}
      beforeActivation={beforeActivation}
    >
      {children}
    </InvestorAccount>
  );
}

function InvestorAccount({
  session,
  beforeActivation,
  children,
}: AccountStatusProps & { session: Session }) {
  const { handleSessionError } = useAuth();
  const queryClient = useQueryClient();
  const queryKey = ["mts", session.id, "account"];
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
  async function submitAccount(pin: string, key: string) {
    try {
      const result = await openAccount(session.accessToken, key, pin);
      if (queryClient.getQueryState(queryKey)) {
        queryClient.setQueryData(queryKey, result);
      }
    } catch (error) {
      handleSessionError(session, error);
      throw error;
    }
  }

  if (account.data?.status === "ACTIVE" && children) return children;

  return (
    <>
      {beforeActivation}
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
            <AccountOpeningForm open={submitAccount} />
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
    </>
  );
}

function AccountOpeningForm({
  open,
}: {
  open: (pin: string, key: string) => Promise<void>;
}) {
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { isSubmitting },
  } = useForm({ defaultValues: { accountPin: "" } });
  const accountPin = useWatch({ control, name: "accountPin" });
  const [requestKey, setRequestKey] = useState(() => crypto.randomUUID());
  const [error, setError] = useState("");
  const submitted = useRef(false);
  const submitting = useRef(false);

  const pinField = register("accountPin");

  async function submit(fields: { accountPin: string }) {
    const result = accountPinSchema.safeParse(fields.accountPin);
    if (!result.success || submitting.current) return;
    submitting.current = true;
    submitted.current = true;
    setError("");
    try {
      await open(result.data, requestKey);
      reset();
    } catch (error) {
      setError(requestMessage(error));
    } finally {
      submitting.current = false;
    }
  }

  return (
    <form
      className="auth-fields account-opening-form"
      onSubmit={(event) => void handleSubmit(submit)(event)}
    >
      <label>
        계좌 비밀번호
        <input
          type="password"
          inputMode="numeric"
          autoComplete="new-password"
          minLength={4}
          maxLength={4}
          pattern="[0-9]{4}"
          required
          readOnly={isSubmitting}
          placeholder="숫자 4자리"
          {...pinField}
          onChange={(event) => {
            if (submitted.current) {
              setRequestKey(crypto.randomUUID());
              submitted.current = false;
            }
            setError("");
            void pinField.onChange(event);
          }}
        />
      </label>
      <button
        className="auth-primary"
        disabled={
          isSubmitting || !accountPinSchema.safeParse(accountPin).success
        }
      >
        {isSubmitting ? "계좌 개설 중…" : "모의 증권계좌 개설하기"}
      </button>
      {error && (
        <p role="alert" className="auth-error">
          {error}
        </p>
      )}
    </form>
  );
}
