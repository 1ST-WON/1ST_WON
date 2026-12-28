import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { getAccount, verifyAccountPin } from "@/features/account/api/account";
import { getPosition } from "@/features/account/api/balances";
import { showcaseSecurity } from "@/features/offering/mocks/showcase";
import { useAuth } from "@/features/auth/hooks/useAuth";
import {
  isShowcaseAccount,
  publicShowcasePin,
} from "@/features/auth/showcasePin";
import "@/features/auth/components/demo-account-confirmation.css";
import { requestMessage } from "@/shared/api/client";
import { presentationSecurity } from "@/shared/api/presentationOfferings";
import { wattOn } from "@/shared/api/wattOn";
import { useMtsRead } from "@/shared/api/useMtsRead";
import { Icon } from "@/shared/components/Icon";
import { ReadState } from "@/shared/components/ReadState";
import { reviewerBuy, reviewerSell } from "@/shared/ReviewerLifecycleGuide";
import {
  addUnits,
  amountForUnits,
  formatBasisPoints,
  formatInteger,
  formatWon,
} from "@/shared/lib/money";
import { createOrder, validateOrder } from "../api/orders";
import type { InvestorOrder, OrderInput } from "../api/orders";
import { useTokenList } from "../hooks/useTokenList";
import type { getTradableSecurity } from "../api/tradableSecurities";

const zero = BigInt(0);
const limit = BigInt(999999);
const demoTradingPrice = BigInt(10_000);
const shortcuts = [BigInt(1), BigInt(5), BigInt(10)];
const orderFields = z.object({
  quantity: z.string().regex(/^\d{1,6}$/),
  limitPrice: z.string().regex(/^\d{1,19}$/),
});
const reasons: Record<string, string> = {
  "TRADE-002": "매도할 수 있는 보유 토큰이 부족해요.",
  "TRADE-003": "주문 가능 금액이 부족해요.",
  "TRADE-004": "현재 주문할 수 없는 종목이에요.",
  "COMMON-007": "거래 가능한 계좌인지 확인해 주세요.",
};

type Intent = {
  key: string;
  input: OrderInput;
  validation: Awaited<ReturnType<typeof validateOrder>>;
};

export default function OrderTicket({
  security,
  side,
  onClose,
}: {
  security: Awaited<ReturnType<typeof getTradableSecurity>>;
  side: OrderInput["side"];
  onClose: () => void;
}) {
  const { notify, navigate } = useTokenList();
  const { session, handleSessionError } = useAuth();
  const queryClient = useQueryClient();
  const router = useNavigate();
  const [params] = useSearchParams();
  const currentGuide = params.get("guide");
  const reviewing =
    currentGuide === reviewerSell || currentGuide === reviewerBuy;
  const account = useMtsRead(["account"], getAccount);
  const accountId = account.data?.accountId ?? "";
  const position = useMtsRead(
    ["position", accountId, security.securityId],
    (token, signal) =>
      getPosition(token, accountId, security.securityId, signal),
    side === "SELL" && Boolean(accountId),
  );
  const dialog = useRef<HTMLDialogElement>(null);
  const inFlight = useRef(false);
  const orderKeys = useRef(new Map<string, string>());
  const [intent, setIntent] = useState<Intent | null>(null);
  const [receipt, setReceipt] = useState<InvestorOrder | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [pin, setPin] = useState("");
  const product = presentationSecurity(security.securityId);
  const buy = side === "BUY";
  const minimumPrice = BigInt(security.orderConditions.minimumLimitPrice);
  const defaultLimitPrice =
    (!buy || product?.mockId === "WO202") && demoTradingPrice > minimumPrice
      ? demoTradingPrice
      : minimumPrice;
  const { control, setValue, register, handleSubmit } = useForm({
    defaultValues: {
      quantity: "",
      limitPrice: defaultLimitPrice.toString(),
    },
  });
  const [units, limitPrice] = useWatch({
    control,
    name: ["quantity", "limitPrice"],
  });
  const quantity = BigInt(units || "0");
  const price = buy
    ? /^\d+$/.test(limitPrice)
      ? BigInt(limitPrice)
      : zero
    : defaultLimitPrice;
  const direction = buy ? "매수" : "매도";
  const verb = buy ? "구매" : "판매";
  const name =
    showcaseSecurity(security.securityId)?.title ??
    product?.name ??
    (security.securityId === wattOn.securityId
      ? wattOn.name
      : "종목 " + security.securityId.slice(0, 8));
  const valid =
    quantity >= BigInt(security.orderConditions.minimumQuantity) &&
    quantity > zero &&
    quantity <= limit &&
    price >= minimumPrice &&
    price > zero;
  const total = intent
    ? amountForUnits(
        BigInt(intent.input.quantity),
        BigInt(intent.input.limitPrice),
      )
    : amountForUnits(quantity, price);
  const feeLabel = formatBasisPoints(BigInt(security.feeRateBps));

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    element.showModal();
    return () => element.close();
  }, []);

  async function start(fields: z.input<typeof orderFields>) {
    if (!session || !account.data || !valid || inFlight.current) return;
    const parsed = orderFields.safeParse(fields);
    if (!parsed.success) return;
    const input = {
      accountId: account.data.accountId,
      securityId: security.securityId,
      side,
      quantity: String(BigInt(parsed.data.quantity)),
      limitPrice: price.toString(),
    };
    const draft = JSON.stringify(input);
    const key = orderKeys.current.get(draft) ?? crypto.randomUUID();
    orderKeys.current.set(draft, key);
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      const validation = await validateOrder(session.accessToken, input);
      if (validation.eligible) setIntent({ key, input, validation });
      else
        setError(
          validation.reasonCodes
            .map((code) => reasons[code] ?? code)
            .join(" ") || "지금은 주문할 수 없어요.",
        );
    } catch (failure) {
      handleSessionError(session, failure);
      setError(requestMessage(failure));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  async function confirm() {
    if (
      !intent ||
      !session ||
      receipt ||
      !/^\d{4}$/.test(pin) ||
      inFlight.current
    )
      return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    setPin("");
    try {
      await verifyAccountPin(session.accessToken, intent.input.accountId, pin);
      const order = await createOrder(
        session.accessToken,
        intent.key,
        intent.input,
      );
      setReceipt(order);
      queryClient.setQueryData(
        ["mts", session.id, "order", order.orderId],
        order,
      );
      for (const key of ["orders", "cash", "positions", "position"]) {
        void queryClient.invalidateQueries({
          queryKey: ["mts", session.id, key],
        });
      }
      notify(`모의 ${direction} 주문이 접수됐어요.`);
    } catch (failure) {
      handleSessionError(session, failure);
      setError(requestMessage(failure));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return (
    <dialog
      className={`order-dialog ticket ${buy ? "ticket-buy" : "ticket-sell"}`}
      ref={dialog}
      aria-labelledby="order-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
    >
      <div className="order-top">
        <span>{buy ? `모의 매수 · ${name}` : "매도"}</span>
        <button aria-label="주문 창 닫기" disabled={busy} onClick={onClose}>
          <Icon name="close" />
        </button>
      </div>
      <h2 id="order-title">
        {receipt ? "모의 주문 접수 완료" : intent ? "계좌비밀번호 입력" : name}
      </h2>
      {reviewing && <div className="demo-guide-inline" />}
      {!session || (!account.data && account.data !== null) ? (
        <ReadState
          pending={account.isPending}
          error={account.error}
          onLogin={() => navigate("auth")}
          onRetry={() => void account.refetch()}
          missing="거래할 계좌를 찾을 수 없어요."
        />
      ) : receipt && intent ? (
        <div className="ticket-receipt">
          <p>{name}</p>
          <strong>
            {formatInteger(BigInt(intent.input.quantity))}토큰 {verb}
          </strong>
          <div className="ticket-total">
            <span>총 {verb} 금액</span>
            <b>{formatWon(total)}</b>
          </div>
          <dl className="ticket-fees">
            <div>
              <dt>수수료 ({feeLabel})</dt>
              <dd>{formatWon(BigInt(intent.validation.estimatedFee))}</dd>
            </div>
          </dl>
          <button
            className="ticket-submit"
            onClick={() => {
              const search = new URLSearchParams({ order: receipt.orderId });
              const guide = buy ? "wo202-buy" : "wo202-sell";
              if (reviewing) {
                search.delete("order");
                search.set("receipt", receipt.orderId);
                search.set("guide", buy ? reviewerBuy : reviewerSell);
                search.set("securityId", security.securityId);
              } else if (
                product?.mockId === "WO202" &&
                currentGuide === guide
              ) {
                search.set("guide", guide);
                search.set("securityId", security.securityId);
              }
              void router("/orders?" + search);
            }}
          >
            주문 내역 보기
          </button>
          <button className="ticket-edit" onClick={onClose}>
            확인
          </button>
        </div>
      ) : intent ? (
        <>
          <section className="auth-fields">
            <div className="auth-summary">
              <strong>
                {name} 모의 {direction}
              </strong>
              <p>
                {formatInteger(BigInt(intent.input.quantity))}토큰 ×{" "}
                {formatWon(BigInt(intent.input.limitPrice))} · 총{" "}
                {formatWon(total)} · 수수료{" "}
                {formatWon(BigInt(intent.validation.estimatedFee))}
              </p>
              {intent.validation.requiredCash != null && (
                <p>
                  수수료 포함 필요 금액{" "}
                  {formatWon(BigInt(intent.validation.requiredCash))}
                </p>
              )}
              {intent.validation.availableQuantity != null && (
                <p>
                  매도 가능 수량{" "}
                  {formatInteger(BigInt(intent.validation.availableQuantity))}
                  토큰
                </p>
              )}
            </div>
            <form
              className="auth-fields"
              onSubmit={(event) => {
                event.preventDefault();
                void confirm();
              }}
            >
              <label>
                계좌비밀번호 4자리
                <input
                  type="password"
                  inputMode="numeric"
                  autoComplete="off"
                  pattern="[0-9]{4}"
                  maxLength={4}
                  required
                  value={pin}
                  disabled={busy}
                  onChange={(event) =>
                    setPin(event.target.value.replace(/\D/g, ""))
                  }
                />
              </label>
              {reviewing &&
                account.data?.pinRegistered &&
                isShowcaseAccount(accountId) && (
                  <p className="auth-hint">
                    계좌 비밀번호:{" "}
                    <strong className="auth-pin-value">
                      {publicShowcasePin}
                    </strong>
                  </p>
                )}
              <button
                className="auth-primary"
                disabled={pin.length !== 4 || busy}
              >
                인증하기
              </button>
            </form>
          </section>
          <button
            className="ticket-edit"
            disabled={busy}
            onClick={() => {
              setIntent(null);
              setPin("");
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
          <p className="ticket-name">{name}</p>
          <div className="ticket-unit">
            <label htmlFor="ticket-price">1토큰당 지정가</label>
            {buy ? (
              <input
                id="ticket-price"
                type="text"
                inputMode="numeric"
                pattern="[0-9]+"
                maxLength={19}
                required
                disabled={busy}
                {...register("limitPrice")}
              />
            ) : (
              <output id="ticket-price">{formatWon(price)}</output>
            )}
          </div>
          <div className="ticket-quantity">
            <label htmlFor="ticket-units">{verb} 수량</label>
            {!buy && position.data && !position.isError && (
              <p className="asset-note">
                매도 가능{" "}
                {formatInteger(BigInt(position.data.availableQuantity))}좌
              </p>
            )}
            <div className="quantity-input">
              <input
                id="ticket-units"
                type="text"
                inputMode="numeric"
                pattern="[0-9]+"
                autoComplete="off"
                placeholder={`몇 토큰 ${verb}할까요?`}
                value={units}
                maxLength={6}
                disabled={busy}
                onChange={(event) => {
                  if (/^\d{0,6}$/.test(event.target.value))
                    setValue("quantity", event.target.value);
                }}
              />
              <span>토큰</span>
            </div>
            <div className="quantity-shortcuts">
              {shortcuts.map((step) => (
                <button
                  type="button"
                  key={String(step)}
                  disabled={busy || addUnits(quantity, step) > limit}
                  onClick={() =>
                    setValue("quantity", String(addUnits(quantity, step)))
                  }
                >
                  +{String(step)}토큰
                </button>
              ))}
              <button
                type="button"
                disabled={busy || !units}
                onClick={() => setValue("quantity", "")}
              >
                초기화
              </button>
            </div>
          </div>
          <div className="ticket-total" aria-live="polite">
            <span>총 {verb} 금액</span>
            <strong>{formatWon(total)}</strong>
          </div>
          {price < minimumPrice && (
            <p className="auth-error">
              최소 지정가는 {formatWon(minimumPrice)}이에요.
            </p>
          )}
          {(!account.data || !account.data.tradingEnabled) && (
            <p className="auth-error">
              {account.data
                ? "계좌 상태를 확인해 주세요."
                : "모의 계좌를 개설해 주세요."}
            </p>
          )}
          <button
            className="ticket-submit"
            disabled={!valid || !account.data?.tradingEnabled || busy}
          >
            {verb}하기
          </button>
        </form>
      )}
      {error && session && (
        <p className="auth-error" role="alert">
          {error}
        </p>
      )}
    </dialog>
  );
}
