import { useEffect, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { Icon } from "@/shared/components/Icon";
import { ReadState } from "@/shared/components/ReadState";
import { useMtsRead } from "@/shared/api/useMtsRead";
import { MtsApiError } from "@/shared/api/client";
import { formatInteger, formatWon } from "@/shared/lib/money";
import { getAccount } from "@/features/account/api/account";
import { useAuth } from "@/features/auth/hooks/useAuth";
import {
  acknowledgeDisclosure,
  applySubscription,
  reasonMessage,
  subscriptionError,
  subscriptionStatus,
} from "../api/subscriptions";
import type { SubscriptionReceipt } from "../api/subscriptions";
import type { getPublicOffering } from "../api/publicOfferings";

type Offering = Awaited<ReturnType<typeof getPublicOffering>>;
const quantityRule = z.string().regex(/^[1-9][0-9]{0,77}$/);

export default function PublicSubscriptionFlow({
  offering,
  open,
  onClose,
  onViewHistory,
  onLogin,
  onRefreshDisclosure,
}: {
  offering: Offering;
  open: boolean;
  onClose: () => void;
  onViewHistory: () => void;
  onLogin: () => void;
  onRefreshDisclosure: () => void;
}) {
  const { session, handleSessionError } = useAuth();
  const queryClient = useQueryClient();
  const account = useMtsRead(["account"], getAccount, open);
  const dialog = useRef<HTMLDialogElement>(null);
  const inFlight = useRef(false);
  const [initialKeys] = useState(() => ({
    acknowledgment: crypto.randomUUID(),
    application: crypto.randomUUID(),
  }));
  const ackKey = useRef(initialKeys.acknowledgment);
  const applicationKeys = useRef(new Map<string, string>());
  const [checked, setChecked] = useState(false);
  const [ack, setAck] = useState<{ id: string; accountId: string } | null>(
    null,
  );
  const [intent, setIntent] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<SubscriptionReceipt | null>(null);
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState<string[]>([]);
  const [versionChanged, setVersionChanged] = useState(false);
  const { control, register, handleSubmit } = useForm({
    defaultValues: { quantity: "" },
  });
  const quantity = useWatch({ control, name: "quantity" });

  useEffect(() => {
    if (!open) return;
    const element = dialog.current;
    if (!element) return;
    if (!element.open) element.showModal();
    return () => element.close();
  }, [open]);

  async function confirmDisclosure() {
    if (!session || !account.data || !checked || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setMessages([]);
    try {
      const result = await acknowledgeDisclosure(
        session.accessToken,
        offering.offeringId,
        ackKey.current,
        {
          accountId: account.data.accountId,
          disclosureVersion: offering.disclosureVersion,
        },
      );
      ackKey.current = crypto.randomUUID();
      if (result.eligible)
        setAck({
          id: result.acknowledgmentId,
          accountId: account.data.accountId,
        });
      else
        setMessages(
          result.reasonCodes.length
            ? result.reasonCodes.map(reasonMessage)
            : ["청약 자격 조건을 충족하지 못했어요."],
        );
    } catch (error) {
      handleSessionError(session, error);
      if (error instanceof MtsApiError && error.code === "OFFER-004")
        setVersionChanged(true);
      setMessages([subscriptionError(error, false)]);
    } finally {
      setBusy(false);
      inFlight.current = false;
    }
  }

  async function submitApplication() {
    if (!session || !ack || !intent || receipt || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setMessages([]);
    try {
      const result = await applySubscription(
        session.accessToken,
        offering.offeringId,
        applicationKeys.current.get(intent) ?? initialKeys.application,
        {
          accountId: ack.accountId,
          quantity: intent,
          acknowledgmentId: ack.id,
        },
      );
      setReceipt(result);
      applicationKeys.current.clear();
      for (const key of ["subscriptions", "cash"]) {
        void queryClient.invalidateQueries({
          queryKey: ["mts", session.id, key],
        });
      }
    } catch (error) {
      handleSessionError(session, error);
      if (error instanceof MtsApiError && error.code === "OFFER-004")
        setVersionChanged(true);
      setMessages([subscriptionError(error, true)]);
    } finally {
      setBusy(false);
      inFlight.current = false;
    }
  }

  function chooseQuantity(fields: { quantity: string }) {
    const result = quantityRule.safeParse(fields.quantity);
    if (!result.success) return;
    if (!applicationKeys.current.has(result.data)) {
      applicationKeys.current.set(
        result.data,
        applicationKeys.current.size
          ? crypto.randomUUID()
          : initialKeys.application,
      );
    }
    setMessages([]);
    setIntent(result.data);
  }

  return (
    <dialog
      className="order-dialog ticket ticket-sub"
      ref={dialog}
      aria-labelledby="public-sub-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!inFlight.current) onClose();
      }}
    >
      <div className="order-top">
        <span>청약 준비 {ack ? (intent ? 3 : 2) : 1} / 3</span>
        <button aria-label="청약 창 닫기" disabled={busy} onClick={onClose}>
          <Icon name="close" />
        </button>
      </div>
      <h2 id="public-sub-title">
        {receipt
          ? "청약 접수 완료"
          : intent
            ? "청약 신청 확인"
            : ack
              ? "청약 수량 입력"
              : "설명서·위험 확인"}
      </h2>
      {!session ? (
        <ReadState
          pending={false}
          error={null}
          onLogin={() => {
            onClose();
            onLogin();
          }}
          onRetry={() => undefined}
          missing=""
        />
      ) : receipt ? (
        <div className="ticket-receipt">
          <p>{offering.title}</p>
          <strong>{formatInteger(BigInt(receipt.quantity))}좌 청약</strong>
          <div className="ticket-total">
            <span>필요 증거금</span>
            <b>{formatWon(BigInt(receipt.requiredMargin))}</b>
          </div>
          <p>{subscriptionStatus(receipt.status)}</p>
          <p>청약 번호 {receipt.subscriptionId}</p>
          <button className="ticket-submit" onClick={onViewHistory}>
            내 청약 내역 보기
          </button>
        </div>
      ) : versionChanged ? (
        <button className="ticket-submit" onClick={onRefreshDisclosure}>
          최신 설명서 다시 조회
        </button>
      ) : intent ? (
        <div className="ticket-form">
          <p>
            {offering.title} · {formatInteger(BigInt(intent))}좌
          </p>
          <button
            className="ticket-submit"
            disabled={busy}
            onClick={() => void submitApplication()}
          >
            {busy ? "청약 접수 중…" : "청약 신청하기"}
          </button>
          <button
            className="ticket-edit"
            disabled={busy}
            onClick={() => {
              setIntent(null);
              setMessages([]);
            }}
          >
            수량 다시 입력
          </button>
        </div>
      ) : ack ? (
        <form
          className="ticket-form"
          onSubmit={(event) => void handleSubmit(chooseQuantity)(event)}
        >
          <div className="ticket-unit">
            <span>1좌 청약가</span>
            <strong>{formatWon(BigInt(offering.unitPrice))}</strong>
          </div>
          <div className="ticket-quantity">
            <label htmlFor="public-sub-units">청약 수량</label>
            <div className="quantity-input">
              <input
                id="public-sub-units"
                type="text"
                inputMode="numeric"
                pattern="[1-9][0-9]{0,77}"
                maxLength={78}
                autoComplete="off"
                required
                {...register("quantity")}
              />
              <span>좌</span>
            </div>
          </div>
          <button
            className="ticket-submit"
            disabled={!quantityRule.safeParse(quantity).success}
          >
            청약 내용 확인
          </button>
        </form>
      ) : account.isPending || account.isError ? (
        <ReadState
          pending={account.isPending}
          error={account.error}
          onLogin={onLogin}
          onRetry={() => void account.refetch()}
          missing="내 계좌를 찾을 수 없어요."
        />
      ) : !account.data ? (
        <p role="alert">모의 증권계좌를 개설한 뒤 청약할 수 있어요.</p>
      ) : (
        <div className="ticket-form">
          <p>
            {offering.title} · 투자설명서 버전 {offering.disclosureVersion}
          </p>
          <label>
            <input
              type="checkbox"
              checked={checked}
              onChange={(event) => setChecked(event.target.checked)}
            />
            투자설명서와 투자 위험을 확인했어요.
          </label>
          <button
            className="ticket-submit"
            disabled={!checked || busy}
            onClick={() => void confirmDisclosure()}
          >
            {busy ? "청약 자격 확인 중…" : "확인하고 수량 입력"}
          </button>
        </div>
      )}
      {messages.length > 0 && (
        <div className="sub-limit" role="alert">
          {messages.map((message) => (
            <p key={message}>{message}</p>
          ))}
        </div>
      )}
    </dialog>
  );
}
