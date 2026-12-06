import { useForm } from "react-hook-form";
import { useNavigate } from "react-router-dom";
import { z } from "zod";
import { kstLocalInputToIso } from "@/shared/lib/datetime";
import { inputClass, primaryButtonClass } from "@/shared/ui/form";
import {
  createOffering,
  proposePdfContract,
  type ApplicationDetail,
} from "./api";
import { useWorkflowMutation } from "./useWorkflowMutation";

const pdfInput = z
  .file()
  .min(1)
  .max(10 * 1024 * 1024)
  .refine(
    (file) =>
      file.type === "application/pdf" ||
      file.name.toLowerCase().endsWith(".pdf"),
  );

export function ContractForm({
  id,
  version,
  available,
}: {
  id: string;
  version: number;
  available: boolean;
}) {
  const form = useForm<{ file: FileList }>();
  const { mutation, retry, forbidden } = useWorkflowMutation(
    (uploadKey, proposalKey, input: { file: File; version: number }) =>
      proposePdfContract(id, uploadKey, proposalKey, input),
    () => form.reset(),
  );

  return (
    <div className="space-y-3">
      {mutation.error && <p role="alert">{mutation.error.message}</p>}
      {mutation.data && (
        <p role="status">계약 v{mutation.data.version}을 제안했습니다.</p>
      )}
      {available && !forbidden && (
        <form
          onSubmit={form.handleSubmit(({ file }) => {
            if (retry) {
              mutation.mutate(retry);
              return;
            }
            const input = pdfInput.safeParse(file?.item(0));
            if (!input.success) {
              form.setError("file", {
                message: "10 MiB 이하의 PDF 계약서를 선택해 주세요.",
              });
              return;
            }
            mutation.mutate({ file: input.data, version });
          })}
        >
          <fieldset className="space-y-2" disabled={mutation.isPending}>
            <legend className="font-bold">계약서 v{version} 제안</legend>
            {!retry && (
              <label className="block">
                투자계약서 PDF
                <input
                  type="file"
                  accept=".pdf,application/pdf"
                  className="block"
                  {...form.register("file")}
                />
              </label>
            )}
            {form.formState.errors.file && (
              <p role="alert">{form.formState.errors.file.message}</p>
            )}
            <button type="submit" className={primaryButtonClass}>
              {mutation.isPending
                ? "제안 중…"
                : retry
                  ? "같은 요청 다시 보내기"
                  : "PDF 등록 및 계약 제안"}
            </button>
          </fieldset>
        </form>
      )}
    </div>
  );
}

const offeringForm = z.object({
  title: z.string().trim().min(1).max(200),
  targetQuantity: z.string().regex(/^[1-9][0-9]{0,77}$/),
  unitPrice: z.string().regex(/^[1-9][0-9]{0,18}$/),
  subscriptionLimit: z.string().regex(/^[1-9][0-9]{0,77}$/),
  opensAt: z.string().min(1),
  closesAt: z.string().min(1),
});

export function OfferingForm({
  request,
  title,
  available,
}: {
  request: ApplicationDetail;
  title?: string;
  available: boolean;
}) {
  const navigate = useNavigate();
  const form = useForm<z.input<typeof offeringForm>>({
    defaultValues: {
      title: title ?? "",
      targetQuantity: request.desiredQuantity,
      unitPrice: request.desiredUnitPrice,
    },
  });
  type Input = z.output<typeof offeringForm>;
  const { mutation, retry, forbidden } = useWorkflowMutation(
    (key, _, input: Input) =>
      createOffering(key, {
        ...input,
        applicationId: request.applicationId,
        marginRateBps: 10000,
      }),
  );
  const offeringId = mutation.data?.offeringId ?? request.offeringId;
  const fields = [
    { name: "title", label: "공모상품명", type: "text" },
    { name: "targetQuantity", label: "목표 발행 좌수", type: "text" },
    { name: "unitPrice", label: "1좌 금액(원)", type: "text" },
    { name: "subscriptionLimit", label: "개인 청약 한도(좌)", type: "text" },
    { name: "opensAt", label: "청약 시작(KST)", type: "datetime-local" },
    { name: "closesAt", label: "청약 마감(KST)", type: "datetime-local" },
  ] as const;

  return (
    <div className="space-y-3">
      {mutation.error && <p role="alert">{mutation.error.message}</p>}
      {offeringId && (
        <div className="space-y-2">
          <p role="status">공모 조건이 확정됐습니다.</p>
          <button
            type="button"
            className={primaryButtonClass}
            onClick={() =>
              navigate(`/filings?id=${encodeURIComponent(offeringId)}`)
            }
          >
            증권신고로 이동
          </button>
        </div>
      )}
      {available && !offeringId && !forbidden && (
        <form
          onSubmit={form.handleSubmit((values) => {
            if (retry) {
              mutation.mutate(retry);
              return;
            }
            const parsed = offeringForm.safeParse(values);
            if (!parsed.success) {
              form.setError("root", {
                message: "공모상품명과 좌수·단가·한도·기간을 확인해 주세요.",
              });
              return;
            }
            const { opensAt, closesAt, ...terms } = parsed.data;
            const start = kstLocalInputToIso(opensAt);
            const end = kstLocalInputToIso(closesAt);
            if (!start || !end || start >= end) {
              form.setError("root", {
                message: "청약 마감 시각은 시작 시각보다 뒤여야 합니다.",
              });
              return;
            }
            mutation.mutate({ ...terms, opensAt: start, closesAt: end });
          })}
        >
          <fieldset className="space-y-3" disabled={mutation.isPending}>
            <legend className="font-bold">공모 조건 확정</legend>
            {!retry && (
              <div className="grid gap-3 sm:grid-cols-2">
                {fields.map(({ name, label, type }) => (
                  <label className="block" key={name}>
                    {label}
                    <input
                      className={inputClass}
                      type={type}
                      {...form.register(name)}
                    />
                  </label>
                ))}
                <p>증거금률 100%</p>
              </div>
            )}
            {form.formState.errors.root && (
              <p role="alert">{form.formState.errors.root.message}</p>
            )}
            <button type="submit" className={primaryButtonClass}>
              {mutation.isPending
                ? "저장 중…"
                : retry
                  ? "같은 요청 다시 보내기"
                  : "공모 조건 확정"}
            </button>
          </fieldset>
        </form>
      )}
    </div>
  );
}
