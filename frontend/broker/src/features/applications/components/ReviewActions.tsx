import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { BrokerApiError } from "@/shared/api/require-data";
import { inputClass, primaryButtonClass } from "@/shared/ui/form";
import {
  documentTypeLabels,
  reviewDetailKey,
  reviewListKey,
  submitReview,
  type ReviewAction,
} from "../api";

const documentTypes = [
  "BUSINESS_PLAN",
  "COST_ESTIMATE",
  "CONTRACT",
  "OTHER",
] as const;
const actionInput = z
  .object({
    action: z.enum(["APPROVED", "REJECTED", "SUPPLEMENT"]),
    reason: z
      .string()
      .trim()
      .max(2000, "사유는 2,000자까지 입력할 수 있습니다."),
    missingDocumentTypes: z.array(z.enum(documentTypes)),
  })
  .superRefine((value, context) => {
    if (value.action !== "APPROVED" && !value.reason) {
      context.addIssue({
        code: "custom",
        path: ["reason"],
        message: "사유를 입력해 주세요.",
      });
    }
    if (value.action === "SUPPLEMENT" && !value.missingDocumentTypes.length) {
      context.addIssue({
        code: "custom",
        path: ["missingDocumentTypes"],
        message: "보완할 증빙 유형을 선택해 주세요.",
      });
    }
  });

export function ReviewActions({
  id,
  available,
}: {
  id: string;
  available: boolean;
}) {
  const queryClient = useQueryClient();
  const [key, setKey] = useState(() => crypto.randomUUID());
  const [receipt, setReceipt] = useState("");
  const form = useForm<z.input<typeof actionInput>>({
    defaultValues: { action: "APPROVED", reason: "", missingDocumentTypes: [] },
  });
  const refreshReview = async (reviewId: string) => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: reviewListKey }),
      queryClient.invalidateQueries({ queryKey: reviewDetailKey(reviewId) }),
    ]);
  };
  const mutation = useMutation({
    retry: false,
    mutationFn: (action: ReviewAction) => submitReview(id, key, action),
    onMutate: () => setReceipt(""),
    onSuccess: async (result, action) => {
      setKey(crypto.randomUUID());
      setReceipt(
        action.kind === "supplement"
          ? "보완 요청을 접수했습니다."
          : "심사 결정을 접수했습니다.",
      );
      form.reset();
      await refreshReview(result.reviewId);
    },
    onError: async (error) => {
      if (
        error instanceof BrokerApiError &&
        (error.code === "COMMON-005" ||
          error.code === "COMMON-007" ||
          error.status === 422)
      ) {
        await refreshReview(id);
      }
    },
  });
  const error = mutation.error;
  const status = error && "status" in error ? error.status : undefined;
  const forbidden = status === 401 || status === 403;
  const retryAction =
    error &&
    (status === undefined || (typeof status === "number" && status >= 500))
      ? mutation.variables
      : undefined;
  const supplement = form.watch("action") === "SUPPLEMENT";
  const errors = form.formState.errors;

  function submit(values: z.input<typeof actionInput>) {
    const parsed = actionInput.safeParse(values);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if (field === "reason" || field === "missingDocumentTypes") {
          form.setError(field, { message: issue.message });
        }
      }
      return;
    }
    const { action, reason, missingDocumentTypes } = parsed.data;
    mutation.mutate(
      action === "SUPPLEMENT"
        ? { kind: "supplement", body: { reason, missingDocumentTypes } }
        : {
            kind: "decision",
            body: { decision: action, reason: reason || undefined },
          },
    );
  }

  return (
    <div className="space-y-3">
      {error && (
        <p role="alert" className="text-up">
          {error.message}
        </p>
      )}
      {receipt && <p role="status">{receipt}</p>}
      {available && !forbidden && retryAction && (
        <button
          type="button"
          className={primaryButtonClass}
          onClick={() => mutation.mutate(retryAction)}
        >
          같은 요청 다시 보내기
        </button>
      )}
      {available && !forbidden && !retryAction && (
        <form onSubmit={form.handleSubmit(submit)}>
          <fieldset disabled={mutation.isPending} className="space-y-3">
            <legend className="mb-2 font-bold">심사 처리</legend>
            <label className="block">
              처리 유형
              <select className={inputClass} {...form.register("action")}>
                <option value="APPROVED">승인</option>
                <option value="REJECTED">반려</option>
                <option value="SUPPLEMENT">보완 요청</option>
              </select>
            </label>
            {supplement && (
              <fieldset>
                <legend>보완할 증빙</legend>
                <div className="flex flex-wrap gap-3">
                  {documentTypes.map((type) => (
                    <label key={type} className="flex items-center gap-1">
                      <input
                        type="checkbox"
                        value={type}
                        {...form.register("missingDocumentTypes")}
                      />
                      {documentTypeLabels[type]}
                    </label>
                  ))}
                </div>
                {errors.missingDocumentTypes && (
                  <p role="alert">{errors.missingDocumentTypes.message}</p>
                )}
              </fieldset>
            )}
            <label className="block">
              사유
              <textarea
                className="block w-full rounded-xl border border-line p-3"
                rows={3}
                maxLength={2000}
                {...form.register("reason")}
              />
            </label>
            {errors.reason && <p role="alert">{errors.reason.message}</p>}
            <button type="submit" className={primaryButtonClass}>
              {mutation.isPending ? "요청 중…" : "접수 요청"}
            </button>
          </fieldset>
        </form>
      )}
    </div>
  );
}
