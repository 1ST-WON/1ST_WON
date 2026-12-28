import { useEffect, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  getAccount,
  registerAccountPin,
  verifyAccountPin,
} from "@/features/account/api/account";
import { useAuth } from "@/features/auth/hooks/useAuth";
import {
  isShowcaseAccount,
  publicShowcasePin,
} from "@/features/auth/showcasePin";
import { useMtsRead } from "@/shared/api/useMtsRead";
import { MtsApiError, requestMessage } from "@/shared/api/client";
import { GuideNext } from "@/shared/MtsDemoGuide";
import { GuideFocus } from "@/shared/GuideFocus";
import "@/shared/guide-focus.css";
import {
  acknowledgeDisclosure,
  hasAcceptedSubscription,
  listSubscriptions,
  applySubscription,
  reasonMessage,
  subscriptionError,
  subscriptionStatus,
  type SubscriptionReceipt,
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

type SubmissionProof = { accountId: string; acknowledgmentId: string };
type TicketItem = {
  id?: Offering["id"];
  name: string;
  issuer: string;
  unitPrice: bigint;
  unitLabel: string;
  minUnits: bigint;
  maxUnits?: bigint;
};

const quantityGuide = [
  {
    selector: "[data-subscription-quantity-next]",
    placement: "left" as const,
    heading: "청약 수량 확인하기",
    tip: "입력한 수량과 청약금을 확인한 뒤 청약하기를 눌러요.",
  },
  {
    selector: "#sub-units",
    placement: "left" as const,
    heading: "청약 수량 입력하기",
    tip: "청약할 수량을 입력하거나 아래의 수량 추가 버튼을 눌러요.",
  },
];
const pinGuide = [
  {
    selector: "[data-subscription-register-pin]",
    placement: "left" as const,
    heading: "시연용 계좌비밀번호 등록하기",
    tip: "아래에 표시된 시연용 번호를 이 계좌에 먼저 등록해요.",
  },
  {
    selector: ".auth-primary",
    placement: "left" as const,
    heading: "계좌 인증 후 청약 신청",
    tip: "인증하기를 누르면 계좌비밀번호를 확인하고 청약을 신청해요.",
  },
  {
    selector: '.auth-fields input[type="password"]',
    placement: "left" as const,
    heading: "계좌비밀번호 입력하기",
    tip: "MTS에서 설정한 계좌비밀번호 4자리를 입력해요.",
  },
];
const submittedGuide = [
  {
    selector: ".ticket-receipt .ticket-submit",
    placement: "left" as const,
    heading: "청약 접수 결과 확인",
    tip: "접수 수량과 증거금을 확인하고 내 청약 내역을 열어 보세요.",
  },
];

function accountPinHint(
  account: Awaited<ReturnType<typeof getAccount>> | undefined,
  showPublicPin: boolean,
) {
  if (account?.pinRegistered === false)
    return "등록된 계좌비밀번호가 없어요. 시연 담당자에게 문의해 주세요.";
  return showPublicPin ? (
    <>
      계좌 비밀번호:{" "}
      <strong className="auth-pin-value">{publicShowcasePin}</strong>
    </>
  ) : (
    "이 계좌에 등록한 계좌비밀번호 4자리를 입력해 주세요."
  );
}

export default function SubscriptionTicket({
  item,
  acknowledgement,
  onClose,
  onViewHistory,
  open = true,
  guided = false,
  live,
}: {
  item: TicketItem;
  acknowledgement: Acknowledgement;
  onClose: () => void;
  onViewHistory?: (subscriptionId: string) => void;
  open?: boolean;
  guided?: boolean;
  live?: {
    offering: Awaited<ReturnType<typeof getPublicOffering>>;
    onLogin: () => void;
    onePerOffering?: boolean;
    initialProof?: SubmissionProof;
    onRefreshDisclosure: () => void;
  };
}) {
  const demo = useOfferingDemo();
  const { session, handleSessionError } = useAuth();
  const queryClient = useQueryClient();
  const account = useMtsRead(["account"], getAccount, open && Boolean(live));
  const activeAccountId = account.data?.accountId;
  const demoAccount = Boolean(live && isShowcaseAccount(activeAccountId));
  const publicPinsEnabled =
    import.meta.env.VITE_MTS_PUBLIC_SHOWCASE_PINS === "true" && demoAccount;
  const showPublicPin = publicPinsEnabled || (guided && demoAccount);
  const canRegisterDemoPin =
    publicPinsEnabled && account.data?.pinRegistered === false;
  const [pinRegistrationKey] = useState(() => crypto.randomUUID());
  const pinRegistration = useMutation({
    mutationFn: ({
      token,
      accountId,
      pin,
    }: {
      token: string;
      accountId: string;
      pin: string;
    }) => registerAccountPin(token, accountId, pinRegistrationKey, pin),
    onSuccess: async () => {
      if (session)
        await queryClient.invalidateQueries({
          queryKey: ["mts", session.id, "account"],
        });
    },
    onError: (failure) => {
      if (session) handleSessionError(session, failure);
      if (failure instanceof MtsApiError && failure.code === "PIN-002") {
        void account.refetch();
      }
    },
  });
  const ackKeys = useRef(new Map<string, string>());
  const orderKeys = useRef(new Map<string, string>());
  const lock = useRef(false);
  const proof = useRef<SubmissionProof | null>(live?.initialProof ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const submitted = useRef(false);
  const [intent, setIntent] = useState<bigint | null>(null);
  const [receipt, setReceipt] = useState<{
    quantity: bigint;
    margin: bigint;
    live?: SubscriptionReceipt;
  } | null>(null);
  const { control, setValue, handleSubmit } = useForm({
    defaultValues: { quantity: "" },
  });
  const input = useWatch({ control, name: "quantity" });
  const unit = item.unitLabel;
  const { minUnits, maxUnits } = item;
  const digits = maxUnits === undefined ? 78 : String(maxUnits).length;
  const quantity = BigInt(input || "0");
  const validQuantity = (units: bigint) =>
    units >= minUnits && (maxUnits === undefined || units <= maxUnits);
  const valid = validQuantity(quantity);
  const amount = (units: bigint) =>
    formatWon(amountForUnits(units, item.unitPrice));

  useEffect(() => {
    if (!open) return;
    const element = dialog.current;
    if (!element) return;
    element.showModal();
    return () => element.close();
  }, [open]);

  const quantitySchema = z
    .string()
    .regex(/^\d+$/)
    .max(digits)
    .transform((value) => BigInt(value))
    .refine(validQuantity);

  function handleFailure(failure: unknown, applying: boolean) {
    if (session) handleSessionError(session, failure);
    if (failure instanceof MtsApiError && failure.code === "OFFER-004") {
      live?.onRefreshDisclosure();
      return;
    }
    if (
      session &&
      failure instanceof MtsApiError &&
      failure.code === "OFFER-005"
    ) {
      void queryClient.invalidateQueries({
        queryKey: ["mts", session.id, "subscriptions"],
      });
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
      const { accountId } = account.data;
      if (proof.current?.accountId !== accountId) {
        const ackKey = ackKeys.current.get(accountId) ?? crypto.randomUUID();
        ackKeys.current.set(accountId, ackKey);
        const response = await acknowledgeDisclosure(
          session.accessToken,
          live.offering.offeringId,
          ackKey,
          {
            accountId,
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
          accountId,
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
    if (intent === null || submitted.current || !item.id) return;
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
          live: response,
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
        if (!lock.current && !pinRegistration.isPending) onClose();
      }}
    >
      <div className="order-top">
        <span>
          {receipt ? "청약 결과" : `청약 준비 ${intent === null ? 2 : 3} / 3`}
        </span>
        <button
          aria-label="청약 창 닫기"
          disabled={busy || pinRegistration.isPending}
          onClick={onClose}
        >
          <Icon name="close" />
        </button>
      </div>
      <h2 id="sub-title">
        {receipt !== null
          ? "청약 접수 완료"
          : intent !== null
            ? "계좌비밀번호 입력"
            : item.issuer || "청약 수량 입력"}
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
          <div className="demo-guide-inline" />
          <div className="ticket-receipt">
            <p>{item.name}</p>
            <strong>
              신청 수량 {formatInteger(receipt.quantity)}
              {unit}
            </strong>
            <div className="ticket-total">
              <span>{onViewHistory ? "필요 증거금" : "청약금"}</span>
              <b>{formatWon(receipt.margin)}</b>
            </div>
            <p className="sub-receipt-note">
              신청 내용은 내 청약 내역에서 확인할 수 있어요.
            </p>
            {onViewHistory && receipt.live && (
              <>
                {receipt.live.status !== "VALID" && (
                  <p>접수 상태 {subscriptionStatus(receipt.live.status)}</p>
                )}
                <p>청약 번호 {receipt.live.subscriptionId}</p>
              </>
            )}
            <button
              type="button"
              className="ticket-submit"
              disabled={busy}
              onClick={() => {
                if (receipt.live && onViewHistory) {
                  onViewHistory(receipt.live.subscriptionId);
                } else {
                  onClose();
                }
              }}
            >
              {onViewHistory ? "내 청약 내역 보기" : "확인"}
            </button>
            {live && <GuideNext after="subscription" />}
          </div>
        </>
      ) : intent !== null ? (
        <>
          <div className="demo-guide-inline" />
          <DemoAccountConfirmation
            title={[item.issuer, `${item.name} 모의 청약`]
              .filter(Boolean)
              .join(" · ")}
            description={`${formatInteger(intent)}${unit} × ${formatWon(item.unitPrice)} · 총 ${amount(intent)}`}
            onConfirm={live ? undefined : confirm}
            onVerify={live ? verifyAndSubmit : undefined}
            pinHint={
              live ? accountPinHint(account.data, showPublicPin) : undefined
            }
            verifyDisabled={canRegisterDemoPin}
            busy={busy || pinRegistration.isPending}
            pinAction={
              canRegisterDemoPin && session && activeAccountId ? (
                <>
                  <button
                    type="button"
                    className="auth-secondary"
                    data-subscription-register-pin
                    disabled={pinRegistration.isPending}
                    onClick={() =>
                      pinRegistration.mutate({
                        token: session.accessToken,
                        accountId: activeAccountId,
                        pin: publicShowcasePin,
                      })
                    }
                  >
                    시연 PIN 등록
                  </button>
                  {pinRegistration.error && (
                    <p className="auth-error" role="alert">
                      {requestMessage(pinRegistration.error)}
                    </p>
                  )}
                </>
              ) : undefined
            }
          />
          <button
            className="ticket-edit"
            disabled={busy || pinRegistration.isPending}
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
          <div className="demo-guide-inline" />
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
                placeholder={
                  maxUnits === undefined
                    ? "수량 입력"
                    : `${formatInteger(minUnits)} ~ ${formatInteger(maxUnits)}`
                }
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
                  disabled={
                    maxUnits !== undefined &&
                    addUnits(quantity, step) > maxUnits
                  }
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
                {maxUnits === undefined
                  ? `${formatInteger(minUnits)}${unit} 이상 입력해 주세요.`
                  : `${formatInteger(minUnits)} ~ ${formatInteger(maxUnits)}${unit} 범위에서 입력해 주세요.`}
              </p>
            )}
          </div>
          <div className="ticket-total" aria-live="polite">
            <span>{onViewHistory ? "총 청약금" : "청약금 (증거금 100%)"}</span>
            <strong>{amount(valid ? quantity : zero)}</strong>
          </div>
          <button
            className="ticket-submit"
            data-subscription-quantity-next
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
      {guided && open && !busy && (
        <GuideFocus
          title="2단계 · MTS 청약"
          targets={
            receipt
              ? submittedGuide
              : intent === null
                ? quantityGuide
                : pinGuide
          }
          waitForSplash
        />
      )}
    </dialog>
  );
}
