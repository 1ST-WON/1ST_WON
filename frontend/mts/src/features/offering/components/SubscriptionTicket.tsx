import { useEffect, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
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
}: {
  item: Offering;
  acknowledgement: Acknowledgement;
  onClose: () => void;
}) {
  const demo = useOfferingDemo();
  const dialog = useRef<HTMLDialogElement>(null);
  const submitted = useRef(false);
  const [intent, setIntent] = useState<bigint | null>(null);
  const [receipt, setReceipt] = useState<bigint | null>(null);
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

  const start = handleSubmit((form) => {
    const result = quantitySchema.safeParse(form.quantity);
    if (!result.success) return;
    setIntent(result.data);
  });

  function confirm() {
    if (intent === null || submitted.current) return;
    submitted.current = true;
    const result = demo.submit(item.id, intent, acknowledgement);
    if (result === "accepted") {
      setReceipt(intent);
    } else {
      submitted.current = false;
      return messages[result];
    }
  }

  return (
    <dialog
      className={`order-dialog ticket ticket-sub${receipt !== null ? " celebrate" : ""}`}
      ref={dialog}
      aria-labelledby="sub-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div className="order-top">
        <span>청약 준비 {intent === null ? 2 : 3} / 3</span>
        <button aria-label="청약 창 닫기" onClick={onClose}>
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
              {formatInteger(receipt)}
              {unit} 청약
            </strong>
            <div className="ticket-total">
              <span>청약금</span>
              <b>{amount(receipt)}</b>
            </div>
            <p className="sub-receipt-note">
              모의 청약이 접수되었습니다. 접수 내용은 청약 화면의 내 청약
              내역에서 확인할 수 있어요.
            </p>
            <button className="ticket-submit" onClick={onClose}>
              확인
            </button>
          </div>
        </>
      ) : intent !== null ? (
        <>
          <DemoAccountConfirmation
            title={`${item.issuer} · ${item.name} 모의 청약`}
            description={`${formatInteger(intent)}${unit} × ${formatWon(item.unitPrice)} · 총 ${amount(intent)}`}
            onConfirm={confirm}
          />
          <button className="ticket-edit" onClick={() => setIntent(null)}>
            수량 다시 입력
          </button>
        </>
      ) : (
        <form className="ticket-form" onSubmit={start}>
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
          <button className="ticket-submit" disabled={!valid}>
            청약하기
          </button>
        </form>
      )}
    </dialog>
  );
}
