import { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import type { PublicationDetail } from "@/features/offering-documents/api";
import { useDocumentMutation } from "@/features/offering-documents/hooks";
import { primaryButtonClass, inputClass } from "@/shared/ui/form";
import { WorkspaceDialog } from "@/shared/ui/WorkspacePanels";
import {
  allocate,
  decide,
  issue,
  pay,
  register,
  settle,
  submitOwnerApproval,
  type Actions,
} from "./api";
import type { Stage } from "./model";

type Input = { reference: string; decision: "APPROVED" | "REJECTED" };
type Action = {
  name: string;
  path: string;
  link: Actions[keyof Actions];
  submit: (key: string, input: Input) => Promise<unknown>;
  field?: {
    kind: "decision" | "approval";
    label: string;
    schema: z.ZodType<string>;
  };
};

function getAction(stage: Stage, data: PublicationDetail): Action | undefined {
  const id = data.offeringId;
  const progress = data.settlement;
  const links = progress?._links;
  if (!id || !progress || !links) return;
  const { allocation, payment, registration, securityId, issuance } = progress;
  const offering = `/api/v1/offerings/${id}`;
  const security = `/api/v1/securities/${securityId}`;
  if (stage === "allocation" && data.version != null) {
    const version = data.version;
    return {
      name: "배정 확정",
      link: links.allocate,
      path: `${offering}/allocation-runs`,
      submit: (key) => allocate(id, key, version),
    };
  }
  if (stage === "payment" && allocation) {
    return {
      name: "납입·환불 처리",
      link: links.settle,
      path: `${offering}/payment-reconciliations`,
      submit: (key) => settle(id, key, allocation.allocationRunId),
    };
  }
  if (stage === "registration" && payment) {
    if (registration) {
      return {
        name: "전자등록 결과 입력",
        link: links.decide,
        path: `/api/v1/electronic-registrations/${registration.registrationId}/decisions`,
        field: {
          kind: "decision",
          label: "전자등록 참조번호",
          schema: z.string().trim().min(1).max(255),
        },
        submit: (key, input) =>
          decide(registration.registrationId, key, {
            decision: input.decision,
            externalReference: input.reference.trim(),
            approvedQuantity:
              input.decision === "APPROVED"
                ? payment.validPaidQuantity
                : undefined,
          }),
      };
    }
    return {
      name: "전자등록 신청",
      link: links.register,
      path: `${offering}/electronic-registrations`,
      submit: (key) => register(id, key, payment.settlementId),
    };
  }
  if (stage === "issuance") {
    if (issuance) {
      return {
        name: "Owner 승인 해시 등록",
        link: links.approve,
        path: `/api/v1/issuances/${issuance.issuanceId}/owner-approvals`,
        field: {
          kind: "approval",
          label: "승인 트랜잭션 해시",
          schema: z
            .string()
            .trim()
            .regex(/^0x[0-9a-fA-F]{64}$/),
        },
        submit: (key, input) =>
          submitOwnerApproval(issuance.issuanceId, key, input.reference.trim()),
      };
    }
    if (securityId && registration && allocation) {
      return {
        name: "발행 명세 생성",
        link: links.issue,
        path: `${security}/issuances`,
        submit: (key) =>
          issue(
            securityId,
            key,
            registration.registrationId,
            allocation.allocationRunId,
          ),
      };
    }
  }
  if (stage === "payout" && securityId && issuance) {
    return {
      name: "조달금 지급 요청",
      link: links.pay,
      path: `${security}/funding-payouts`,
      submit: (key) => pay(securityId, key, issuance.issuanceId),
    };
  }
}

function ActionDialog({ action }: { action: Action }) {
  const [open, setOpen] = useState(false);
  const submitting = useRef(false);
  const { mutation, forbidden, retryInput } = useDocumentMutation(
    (key, attempt: { input: Input; send: Action["submit"] }) =>
      attempt.send(key, attempt.input),
  );
  const form = useForm<Input>({
    defaultValues: { reference: "", decision: "APPROVED" },
  });

  function submit(input: Input) {
    if (submitting.current) return;
    if (
      !retryInput &&
      action.field &&
      !action.field.schema.safeParse(input.reference).success
    ) {
      form.setError("reference", {
        message: `${action.field.label}을 확인해 주세요.`,
      });
      return;
    }
    submitting.current = true;
    mutation.mutate(retryInput ?? { input, send: action.submit }, {
      onSuccess: () => setOpen(false),
      onSettled: () => {
        submitting.current = false;
      },
    });
  }

  return (
    <>
      <button
        type="button"
        className={primaryButtonClass}
        disabled={forbidden || mutation.isPending}
        onClick={() => setOpen(true)}
      >
        {action.name}
      </button>
      {open && (
        <WorkspaceDialog title={action.name} onClose={() => setOpen(false)}>
          <form onSubmit={form.handleSubmit(submit)}>
            <fieldset
              className="space-y-3"
              disabled={forbidden || mutation.isPending}
            >
              {action.field && !retryInput && (
                <>
                  {action.field.kind === "decision" && (
                    <label className="block">
                      등록 결과
                      <select
                        className={inputClass}
                        {...form.register("decision")}
                      >
                        <option value="APPROVED">승인</option>
                        <option value="REJECTED">반려</option>
                      </select>
                    </label>
                  )}
                  <label className="block">
                    {action.field.label}
                    <input
                      className={inputClass}
                      {...form.register("reference")}
                    />
                  </label>
                </>
              )}
              {form.formState.errors.reference && (
                <p role="alert">{form.formState.errors.reference.message}</p>
              )}
              {mutation.error && <p role="alert">{mutation.error.message}</p>}
              <button type="submit" className={primaryButtonClass}>
                {mutation.isPending
                  ? "처리 중…"
                  : retryInput
                    ? "같은 요청 다시 보내기"
                    : "확인"}
              </button>
            </fieldset>
          </form>
        </WorkspaceDialog>
      )}
    </>
  );
}

export function SettlementAction({
  stage,
  data,
}: {
  stage: Stage;
  data: PublicationDetail;
}) {
  const action = getAction(stage, data);
  if (
    !action ||
    action.link?.method !== "POST" ||
    action.link.href !== action.path
  )
    return null;
  return <ActionDialog key={action.path} action={action} />;
}
