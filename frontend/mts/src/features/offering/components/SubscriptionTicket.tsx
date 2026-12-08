import { useEffect, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { useQueryClient } from "@tanstack/react-query";
import { getAccount, verifyAccountPin } from "@/features/account/api/account";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { useMtsRead } from "@/shared/api/useMtsRead";
import { MtsApiError, requestMessage } from "@/shared/api/client";
import { GuideNext } from "@/shared/MtsDemoGuide";
import {
  acknowledgeDisclosure,
  hasAcceptedSubscription,
  listSubscriptions,
  applySubscription,
  reasonMessage,
  subscriptionError,
} from "../api/subscriptions";
import type { getPublicOffering } from "../api/publicOfferings";
import { Icon } from "@/shared/components/Icon";
import DemoAccountConfirmation from "@/features/auth/components/DemoAccountConfirmation";
import {
  addUnits,
  amountForUnits,
  formatInteger,
  formatWon,
} from "@/shared/lib/money";
import { useOfferingDemo } from "../hooks/offeringContext";
import type { Acknowledgement } from "../hooks/offeringContext";
import type { Offering } from "../mocks/offerings";
import Confetti from "./Confetti";

const shortcuts = [BigInt(5), BigInt(10), BigInt(50)];
const zero = BigInt(0);
const messages = {
  duplicate: "이미 청약한 상품이에요.",
  closed: "지금은 청약 기간이 아니에요.",
  quantity: "청약 수량을 다시 확인해 주세요.",
  acknowledgement: "설명서와 위험 확인을 먼저 완료해 주세요.",
  insufficientCash: "청약 증거금이 부족해요.",
};

export default function SubscriptionTicket({
  item,
  acknowledgement,
  onClose,
  live,
}: {
  item: Offering;
  acknowledgement: Acknowledgement;
  onClose: () => void;
  live?: {
    offering: Awaited<ReturnType<typeof getPublicOffering>>;
    onLogin: () => void;
    onePerOffering?: boolean;
    onRefreshDisclosure: () => void;
  };
}) {
  const demo = useOfferingDemo();
  const { session, handleSessionError } = useAuth();
  const queryClient = useQueryClient();
  const account = useMtsRead(["account"], getAccount, Boolean(live));
  const [ackKey] = useState(() => crypto.randomUUID());
  const orderKeys = useRef(new Map<string, string>());
  const lock = useRef(false);
  const proof = useRef<{ accountId: string; acknowledgmentId: string } | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const submitted = useRef(false);
  const [intent, setIntent] = useState<bigint | null>(null);
  const [receipt, setReceipt] = useState<{
    quantity: bigint;
    margin: bigint;
  } | null>(null);
  const { control, setValue, handleSubmit } = useForm({
    defaultValues: { quantity: "" },
  });
  const input = useWatch({ control, name: "quantity" });
  const unit = item.unitLabel;
  const digits = String(item.maxUnits).length;
  const quantity = BigInt(input || "0");
  const valid = quantity >= item.minUnits && quantity <= item.maxUnits;
  const amount = (units: bigint) =>
    formatWon(amountForUnits(units, item.unitPrice));

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    element.showModal();
    return () => element.close();
  }, []);

  const quantitySchema = z
    .string()
    .regex(/^\d+$/)
    .transform((value) => BigInt(value))
    .refine((value) => value >= item.minUnits && value <= item.maxUnits);

  function handleFailure(failure: unknown, applying: boolean) {
    if (session) handleSessionError(session, failure);
    if (failure instanceof MtsApiError && failure.code === "OFFER-004") {
      live?.onRefreshDisclosure();
      return;
    }
    setError(subscriptionError(failure, applying));
  }

  async function start(form: { quantity: string }) {
    const result = quantitySchema.safeParse(form.quantity);
    if (!result.success || lock.current) return;
    if (!live) {
      setIntent(result.data);
      return;
    }
    if (!session) {
      live.onLogin();
      return;
    }
    if (!account.data) {
      setError(
        account.isError
          ? requestMessage(account.error)
          : "모의 증권계좌를 개설한 뒤 청약할 수 있어요.",
      );
      return;
    }
    if (acknowledgement.doc !== String(live.offering.disclosureVersion)) {
      live.onRefreshDisclosure();
      return;
    }

    setError("");
    lock.current = true;
    setBusy(true);
    try {
      if (live.onePerOffering) {
        const previous = await listSubscriptions(
          session.accessToken,
          0,
          new AbortController().signal,
          live.offering.offeringId,
        );
        if (hasAcceptedSubscription(previous.items)) {
          setError("이미 청약한 상품이에요. 내 청약 내역을 확인해 주세요.");
          void queryClient.invalidateQueries({
            queryKey: ["mts", session.id, "subscriptions"],
          });
          return;
        }
      }
      if (proof.current?.accountId !== account.data.accountId) {
        const response = await acknowledgeDisclosure(
          session.accessToken,
          live.offering.offeringId,
          ackKey,
          {
            accountId: account.data.accountId,
            disclosureVersion: live.offering.disclosureVersion,
          },
        );
        if (!response.eligible) {
          setError(
            response.reasonCodes.map(reasonMessage).join(" ") ||
              "청약 자격 조건을 충족하지 못했어요.",
          );
          return;
        }
        proof.current = {
          accountId: account.data.accountId,
          acknowledgmentId: response.acknowledgmentId,
        };
      }
      const key = String(result.data);
      if (!orderKeys.current.has(key))
        orderKeys.current.set(key, crypto.randomUUID());
      setIntent(result.data);
    } catch (failure) {
      handleFailure(failure, false);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  function confirm() {
    if (intent === null || submitted.current) return;
    submitted.current = true;
    const result = demo.submit(item.id, intent, acknowledgement);
    if (result === "accepted") {
      setReceipt({
        quantity: intent,
        margin: amountForUnits(intent, item.unitPrice),
      });
    } else {
      submitted.current = false;
      return messages[result];
    }
  }

  async function verifyAndSubmit(pin: string) {
    if (!live || intent === null || !proof.current || lock.current || receipt)
      return;
    if (!session) {
      live.onLogin();
      return;
    }
    const { accountId, acknowledgmentId } = proof.current;
    const quantity = String(intent);
    const key = live.onePerOffering
      ? `demo-subscription:${accountId}:${live.offering.offeringId}`
      : orderKeys.current.get(quantity);
    if (!key) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await verifyAccountPin(session.accessToken, accountId, pin);
      try {
        const response = await applySubscription(
          session.accessToken,
          live.offering.offeringId,
          key,
          { accountId, acknowledgmentId, quantity },
        );
        setReceipt({
          quantity: BigInt(response.quantity),
          margin: BigInt(response.requiredMargin),
        });
        await Promise.all(
          ["subscriptions", "cash"].map((key) =>
            queryClient.invalidateQueries({
              queryKey: ["mts", session.id, key],
            }),
          ),
        );
      } catch (failure) {
        handleFailure(failure, true);
      }
    } catch (failure) {
      handleFailure(failure, false);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return (
    <dialog
      className={`order-dialog ticket ticket-sub${receipt !== null ? " celebrate" : ""}`}
      ref={dialog}
      aria-labelledby="sub-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!lock.current) onClose();
      }}
    >
      <div className="order-top">
        <span>청약 준비 {intent === null ? 2 : 3} / 3</span>
        <button aria-label="청약 창 닫기" disabled={busy} onClick={onClose}>
          <Icon name="close" />
        </button>
      </div>
      <h2 id="sub-title">
        {receipt !== null
          ? "청약 접수 완료"
          : intent !== null
            ? "계좌비밀번호 입력"
            : item.issuer}
      </h2>
      {receipt !== null ? (
        <>
          <Confetti dialogRef={dialog} />
          <img
            className="ticket-bee"
            src={`${import.meta.env.BASE_URL}images/wibee-blue.png`}
            alt=""
            aria-hidden="true"
          />
          <div className="ticket-receipt">
            <p>{item.name}</p>
            <strong>
              {formatInteger(receipt.quantity)}
              {unit} 청약
            </strong>
            <div className="ticket-total">
              <span>청약금</span>
              <b>{formatWon(receipt.margin)}</b>
            </div>
            <p className="sub-receipt-note">
              모의 청약이 접수되었습니다. 접수 내용은 청약 화면의 내 청약
              내역에서 확인할 수 있어요.
            </p>
            <button className="ticket-submit" disabled={busy} onClick={onClose}>
              확인
            </button>
            {live && <GuideNext after="subscription" />}
          </div>
        </>
      ) : intent !== null ? (
        <>
          <DemoAccountConfirmation
            title={`${item.issuer} · ${item.name} 모의 청약`}
            description={`${formatInteger(intent)}${unit} × ${formatWon(item.unitPrice)} · 총 ${amount(intent)}`}
            onConfirm={live ? undefined : confirm}
            onVerify={live ? verifyAndSubmit : undefined}
            busy={busy}
          />
          <button
            className="ticket-edit"
            disabled={busy}
            onClick={() => {
              setIntent(null);
              setError("");
            }}
          >
            수량 다시 입력
          </button>
        </>
      ) : (
        <form
          className="ticket-form"
          onSubmit={(event) => void handleSubmit(start)(event)}
        >
          <p className="ticket-name">{item.name}</p>
          <div className="ticket-unit">
            <span>1{unit} 청약가</span>
            <strong>{formatWon(item.unitPrice)}</strong>
          </div>
          <div className="ticket-quantity">
            <label htmlFor="sub-units">청약 수량</label>
            <div className="quantity-input">
              <input
                id="sub-units"
                type="text"
                inputMode="numeric"
                pattern="[0-9]+"
                autoComplete="off"
                placeholder={`${formatInteger(item.minUnits)} ~ ${formatInteger(item.maxUnits)}`}
                value={input}
                maxLength={digits}
                onChange={(event) => {
                  if (/^\d*$/.test(event.target.value))
                    setValue("quantity", event.target.value);
                }}
              />
              <span>{unit}</span>
            </div>
            <div className="quantity-shortcuts">
              {shortcuts.map((step) => (
                <button
                  type="button"
                  key={String(step)}
                  disabled={addUnits(quantity, step) > item.maxUnits}
                  onClick={() =>
                    setValue("quantity", String(addUnits(quantity, step)))
                  }
                >
                  +{String(step)}
                  {unit}
                </button>
              ))}
              <button
                type="button"
                disabled={!input}
                onClick={() => setValue("quantity", "")}
              >
                초기화
              </button>
            </div>
            {input && !valid && (
              <p className="sub-limit" role="alert">
                {formatInteger(item.minUnits)}
                {unit} 이상 {formatInteger(item.maxUnits)}
                {unit} 이하로 입력해 주세요.
              </p>
            )}
          </div>
          <div className="ticket-total" aria-live="polite">
            <span>청약금 (증거금 100%)</span>
            <strong>{amount(valid ? quantity : zero)}</strong>
          </div>
          <button
            className="ticket-submit"
            disabled={!valid || busy || Boolean(live && account.isFetching)}
          >
            {busy ? "청약 확인 중…" : "청약하기"}
          </button>
        </form>
      )}
      {error && (
        <p className="auth-error" role="alert">
          {error}
        </p>
      )}
    </dialog>
  );
}
