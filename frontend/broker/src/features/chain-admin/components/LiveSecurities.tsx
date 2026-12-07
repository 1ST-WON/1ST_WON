import { useMutation } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import type { PublicationDetail } from "@/features/offering-documents/api";
import { brokerApi } from "@/shared/api/browser-auth";
import { requireData } from "@/shared/api/require-data";
import { WorkspaceDialog } from "@/shared/ui/WorkspacePanels";

const address = z
  .string()
  .trim()
  .regex(/^0x[0-9a-fA-F]{40}$/);
const hash = z
  .string()
  .trim()
  .regex(/^0x[0-9a-fA-F]{64}$/);
const contractFields = {
  identityRegistry: "신원 레지스트리",
  identityRegistryStorage: "신원 레지스트리 저장소",
  trustedIssuersRegistry: "신뢰 발급자 레지스트리",
  claimTopicsRegistry: "클레임 주제 레지스트리",
  compliance: "규정 컨트랙트",
  initialIssuance: "최초 발행 컨트랙트",
  tradeSettlement: "거래 결제 컨트랙트",
  finalRedemption: "최종 소각 컨트랙트",
} as const;

const contractAddresses = z.object({
  identityRegistry: address,
  identityRegistryStorage: address,
  trustedIssuersRegistry: address,
  claimTopicsRegistry: address,
  compliance: address,
  initialIssuance: address,
  tradeSettlement: address,
  finalRedemption: address,
});

const chainInput = z.object({
  factorySalt: z
    .string()
    .trim()
    .min(1)
    .refine((value) => new TextEncoder().encode(value).length <= 256),
  tokenAddress: address,
  contractAddresses,
  creationTxHash: hash,
  setupTxHashes: z
    .string()
    .trim()
    .transform((value) => (value ? value.split(/[\s,]+/) : []))
    .pipe(z.array(hash).max(32)),
});

const securityInput = z.object({
  offeringId: z.uuid(),
  securityCode: z.string().trim().min(1).max(100),
  name: z.string().trim().min(1).max(200),
});

type Field = {
  name: string;
  label: string;
  defaultValue?: string;
  multiline?: boolean;
};

export function Submission<T>({
  label,
  title,
  description,
  fields,
  submit,
  onSuccess,
  compact = false,
}: {
  label: string;
  title: string;
  description: string;
  fields: Field[];
  submit: (values: Record<string, string>, key: string) => Promise<T>;
  onSuccess: (result: T) => Promise<void>;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState(false);
  const key = useRef<string | null>(null);
  const pending = useRef(false);
  const form = useForm<Record<string, string>>();
  const mutation = useMutation({
    mutationFn: (values: Record<string, string>) => {
      if (key.current === null)
        throw new Error("등록 화면을 다시 열어 주세요.");
      return submit(values, key.current);
    },
    onSuccess: async (result) => {
      key.current = null;
      await onSuccess(result);
      setOpen(false);
      setNotice(true);
    },
    onSettled: () => {
      pending.current = false;
    },
  });
  const fieldClass =
    "rounded-xl border border-line bg-[#f4f7fb] px-3 py-2.5 text-small font-normal outline-none focus:border-accent";
  return (
    <>
      <button
        type="button"
        className={`${compact ? "h-8 border-line bg-white text-foreground/85 hover:border-accent" : "h-10 border-accent bg-accent text-white"} rounded-lg border px-3 text-small font-bold disabled:opacity-50`}
        disabled={mutation.isPending}
        onClick={() => {
          key.current ??= crypto.randomUUID();
          form.reset(
            Object.fromEntries(
              fields.map(({ name, defaultValue }) => [
                name,
                defaultValue ?? "",
              ]),
            ),
          );
          mutation.reset();
          setOpen(true);
          setNotice(false);
        }}
      >
        {label}
      </button>
      {notice && (
        <span role="status" className="text-small text-muted">
          요청을 접수했습니다.
        </span>
      )}
      {open && (
        <WorkspaceDialog title={title} onClose={() => setOpen(false)}>
          <p className="mb-4 rounded-xl bg-brand-soft p-3 text-small">
            {description}
          </p>
          <form
            className="space-y-4"
            onSubmit={form.handleSubmit((values) => {
              if (pending.current) return;
              pending.current = true;
              mutation.mutate(values);
            })}
          >
            <fieldset disabled={mutation.isPending} className="space-y-3">
              {fields.map(({ name, label, multiline }) => (
                <label
                  key={name}
                  className="flex flex-col gap-1.5 text-small font-bold"
                >
                  {label}
                  {multiline ? (
                    <textarea
                      rows={3}
                      className={fieldClass}
                      {...form.register(name)}
                    />
                  ) : (
                    <input
                      autoComplete="off"
                      spellCheck={false}
                      className={fieldClass}
                      {...form.register(name)}
                    />
                  )}
                </label>
              ))}
            </fieldset>
            {mutation.error && (
              <p
                role="alert"
                className="rounded-lg bg-red-50 p-3 text-small text-red-800"
              >
                {mutation.error.message}
              </p>
            )}
            <button
              type="submit"
              disabled={mutation.isPending}
              className="rounded-lg bg-accent px-4 py-2 text-small font-bold text-white disabled:opacity-50"
            >
              {mutation.isPending ? "처리 중…" : label}
            </button>
          </form>
        </WorkspaceDialog>
      )}
    </>
  );
}

export function CreateSecurity({
  offering,
  onCreated,
}: {
  offering: PublicationDetail & { offeringId: string };
  onCreated: () => Promise<void>;
}) {
  return (
    <Submission
      label="종목 생성"
      title="업무 종목을 만들까요?"
      description={`${offering.title ?? offering.offeringId} 공모에 업무 종목을 등록합니다.`}
      fields={[
        { name: "securityCode", label: "종목코드" },
        { name: "name", label: "종목명", defaultValue: offering.title },
      ]}
      submit={async (values, key) => {
        const parsed = securityInput.safeParse({
          ...values,
          offeringId: offering.offeringId,
        });
        if (!parsed.success)
          throw new Error("종목코드와 종목명을 확인해 주세요.");
        return requireData(
          await brokerApi.POST("/api/v1/securities", {
            body: parsed.data,
            params: { header: { "Idempotency-Key": key } },
          }),
        );
      }}
      onSuccess={onCreated}
    />
  );
}

const registrationFields = [
  { name: "factorySalt", label: "Factory Salt" },
  { name: "tokenAddress", label: "토큰 주소" },
  ...Object.entries(contractFields).map(([name, label]) => ({ name, label })),
  { name: "creationTxHash", label: "생성 거래 해시" },
  {
    name: "setupTxHashes",
    label: "설정 거래 해시 (선택, 쉼표 또는 줄바꿈으로 구분)",
    multiline: true,
  },
];

export function RegisterChain({
  securityId,
  onRegistered,
}: {
  securityId: string;
  onRegistered: () => Promise<void>;
}) {
  return (
    <Submission
      label="Owner 배포 결과 등록"
      title="Owner 배포 결과를 등록할까요?"
      description="배포한 컨트랙트의 공개 주소와 거래 해시를 브로커에 제출합니다."
      fields={registrationFields}
      submit={async (values, key) => {
        const parsed = chainInput.safeParse({
          ...values,
          contractAddresses: values,
        });
        if (!parsed.success)
          throw new Error(
            "Factory Salt, 컨트랙트 주소와 거래 해시를 확인해 주세요.",
          );
        return requireData(
          await brokerApi.POST("/api/v1/securities/{id}/chain-registrations", {
            body: parsed.data,
            params: {
              path: { id: securityId },
              header: { "Idempotency-Key": key },
            },
          }),
        );
      }}
      onSuccess={onRegistered}
    />
  );
}
