import { useEffect, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import DemoAccountConfirmation from "@/features/auth/components/DemoAccountConfirmation";
import { Icon } from "@/shared/components/Icon";
import {
  addUnits,
  formatInteger,
  formatWon,
  orderAmounts,
} from "@/shared/lib/money";
import { useTokenList } from "../hooks/useTokenList";
import { checkDemoOrder } from "../mocks/orderDemo";
import type { DemoOrder, OrderDraft, OrderSide } from "../mocks/orderDemo";
import type { ProductDetail } from "../mocks/productQuotes";

const zero = BigInt(0);
const limit = BigInt(999999);
const shortcuts = [BigInt(1), BigInt(5), BigInt(10)];
const quantitySchema = z
  .string()
  .regex(/^\d{1,6}$/)
  .transform((value) => BigInt(value))
  .refine((value) => value > zero && value <= limit);
const messages = {
  INSUFFICIENT_CASH: "주문 가능 금액이 부족해요.",
  INSUFFICIENT_QUANTITY: "매도할 수 있는 보유 토큰이 부족해요.",
  RIGHTS_EXTINGUISHED: "권리가 소멸한 종목이에요.",
};

export default function OrderTicket({
  product,
  side,
  onClose,
}: {
  product: ProductDetail;
  side: OrderSide;
  onClose: () => void;
}) {
  const { notify, orderDemo } = useTokenList();
  const dialog = useRef<HTMLDialogElement>(null);
  const submitted = useRef(false);
  const [intentId] = useState(() => crypto.randomUUID());
  const [intent, setIntent] = useState<OrderDraft | null>(null);
  const [receipt, setReceipt] = useState<DemoOrder | null>(null);
  const { control, setValue, handleSubmit } = useForm({
    defaultValues: { quantity: "" },
  });
  const input = useWatch({ control, name: "quantity" });
  const quantity = BigInt(input || "0");
  const buy = side === "order";
  const direction = buy ? "매수" : "매도";
  const verb = buy ? "구매" : "판매";
  const valid = quantity > zero && quantity <= limit && product.price > zero;
  const price = intent ? BigInt(intent.unitPrice) : product.price;
  const draft = {
    id: intentId,
    productId: product.id,
    side,
    quantity: String(quantity),
    unitPrice: String(price),
  };
  const check = valid ? checkDemoOrder(orderDemo.account, draft) : undefined;
  const confirmed = receipt ?? intent;
  const amounts = confirmed
    ? orderAmounts(BigInt(confirmed.quantity), BigInt(confirmed.unitPrice))
    : null;

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    element.showModal();
    return () => element.close();
  }, []);

  const start = handleSubmit((form) => {
    const result = quantitySchema.safeParse(form.quantity);
    if (!result.success || price <= zero) return;
    const next = { ...draft, quantity: String(result.data) };
    if (!checkDemoOrder(orderDemo.account, next).rejection) setIntent(next);
  });

  function confirm() {
    if (!intent || submitted.current) return;
    submitted.current = true;
    const result = orderDemo.submit(intent);
    if ("rejection" in result) {
      submitted.current = false;
      return messages[result.rejection];
    }
    setReceipt(result.receipt);
    notify(
      `${product.issuer} ${formatInteger(BigInt(result.receipt.quantity))}토큰 ${direction}가 완료됐어요.`,
    );
  }

  return (
    <dialog
      className={`order-dialog ticket ${buy ? "ticket-buy" : "ticket-sell"}`}
      ref={dialog}
      aria-labelledby="order-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div className="order-top">
        <span>
          모의 {direction} · {product.id}
        </span>
        <button aria-label="주문 창 닫기" onClick={onClose}>
          <Icon name="close" />
        </button>
      </div>
      <h2 id="order-title">
        {receipt
          ? "모의 주문 완료"
          : intent
            ? "계좌비밀번호 입력"
            : product.issuer}
      </h2>
      {receipt && amounts ? (
        <div className="ticket-receipt">
          <p>{product.name}</p>
          <strong>
            {formatInteger(BigInt(receipt.quantity))}토큰 {verb}
          </strong>
          <div className="ticket-total">
            <span>총 {verb} 금액</span>
            <b>{formatWon(amounts.total)}</b>
          </div>
          <dl className="ticket-fees">
            <div>
              <dt>수수료 (0.2%)</dt>
              <dd>{formatWon(amounts.fee)}</dd>
            </div>
          </dl>
          <button className="ticket-submit" onClick={onClose}>
            확인
          </button>
        </div>
      ) : intent && amounts ? (
        <>
          <DemoAccountConfirmation
            title={`${product.issuer} · ${product.name} 모의 ${direction}`}
            description={`${formatInteger(BigInt(intent.quantity))}토큰 × ${formatWon(price)} · 총 ${formatWon(amounts.total)} · 수수료 ${formatWon(amounts.fee)}`}
            onConfirm={confirm}
          />
          <button className="ticket-edit" onClick={() => setIntent(null)}>
            수량 다시 입력
          </button>
        </>
      ) : (
        <form className="ticket-form" onSubmit={start}>
          <p className="ticket-name">{product.name}</p>
          <div className="ticket-unit">
            <span>1토큰당 가격</span>
            <strong>{formatWon(price)}</strong>
          </div>
          <div className="ticket-quantity">
            <label htmlFor="ticket-units">{verb} 수량</label>
            <div className="quantity-input">
              <input
                id="ticket-units"
                type="text"
                inputMode="numeric"
                pattern="[0-9]+"
                autoComplete="off"
                placeholder={`몇 토큰 ${verb}할까요?`}
                value={input}
                maxLength={6}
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
                  disabled={addUnits(quantity, step) > limit}
                  onClick={() =>
                    setValue("quantity", String(addUnits(quantity, step)))
                  }
                >
                  +{String(step)}토큰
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
          </div>
          <div className="ticket-total" aria-live="polite">
            <span>총 {verb} 금액</span>
            <strong>{formatWon(check?.total ?? zero)}</strong>
          </div>
          {check && (
            <dl className="ticket-fees" aria-live="polite">
              <div>
                <dt>예상 수수료 (0.2%)</dt>
                <dd>{formatWon(check.fee)}</dd>
              </div>
              {buy ? (
                <div>
                  <dt>수수료 포함 필요 금액</dt>
                  <dd>{formatWon(check.requiredCash)}</dd>
                </div>
              ) : (
                <div>
                  <dt>매도 가능 수량</dt>
                  <dd>{formatInteger(check.availableQuantity)}토큰</dd>
                </div>
              )}
            </dl>
          )}
          {check?.rejection && (
            <p className="auth-error" role="alert">
              {messages[check.rejection]}
            </p>
          )}
          <button
            className="ticket-submit"
            disabled={!valid || Boolean(check?.rejection)}
          >
            {verb}하기
          </button>
        </form>
      )}
    </dialog>
  );
}
