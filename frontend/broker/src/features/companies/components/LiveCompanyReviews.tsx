import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { brokerApi } from "@/shared/api/browser-auth";
import { requireData } from "@/shared/api/require-data";
import { PageHeader } from "@/shared/ui/PageHeader";

const decisionInput = z
  .object({
    decision: z.enum(["APPROVED", "REJECTED"]),
    reason: z.string().trim().max(2000),
  })
  .refine((value) => value.decision !== "REJECTED" || value.reason !== "", {
    path: ["reason"],
    message: "반려 사유를 입력해 주세요.",
  });
const statuses = {
  PENDING: "등록 대기",
  APPROVED: "승인 완료",
  REJECTED: "반려",
};
const pageSize = 20;

function CompanyDecision({
  companyId,
  requestedAt,
}: {
  companyId: string;
  requestedAt: string;
}) {
  const queryClient = useQueryClient();
  const [key] = useState(() => crypto.randomUUID());
  const form = useForm<z.input<typeof decisionInput>>({
    defaultValues: { decision: "APPROVED", reason: "" },
  });
  const mutation = useMutation({
    mutationFn: async (request: z.output<typeof decisionInput>) =>
      requireData(
        await brokerApi.POST("/api/v1/companies/{id}/registration-decisions", {
          params: {
            path: { id: companyId },
            header: { "Idempotency-Key": key },
          },
          body: { ...request, requestedAt },
        }),
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ["company-registrations"],
      });
    },
  });

  return (
    <form
      className="mt-4 space-y-3"
      onSubmit={form.handleSubmit((values) => {
        const parsed = decisionInput.safeParse(values);
        if (!parsed.success) {
          form.setError("reason", { message: parsed.error.issues[0]?.message });
          return;
        }
        mutation.mutate(parsed.data);
      })}
    >
      <label className="block">
        처리 결과
        <select
          className="ml-2 rounded border border-line p-1"
          {...form.register("decision")}
        >
          <option value="APPROVED">승인</option>
          <option value="REJECTED">반려</option>
        </select>
      </label>
      <label className="block">
        사유
        <textarea
          className="mt-1 block w-full rounded border border-line p-2"
          {...form.register("reason")}
        />
      </label>
      {form.formState.errors.reason && (
        <p role="alert">{form.formState.errors.reason.message}</p>
      )}
      {mutation.error && <p role="alert">{mutation.error.message}</p>}
      {mutation.isSuccess && <p role="status">등록 결과를 접수했습니다.</p>}
      <button
        className="rounded bg-brand px-4 py-2 text-white"
        type="submit"
        disabled={mutation.isPending || mutation.isSuccess}
      >
        {mutation.isPending ? "처리 중…" : "확정"}
      </button>
    </form>
  );
}

export function LiveCompanyReviews() {
  const [page, setPage] = useState(0);
  const [selectedId, setSelectedId] = useState("");
  const [status, setStatus] = useState<keyof typeof statuses>();
  const registrations = useQuery({
    queryKey: ["company-registrations", page, status],
    queryFn: async ({ signal }) =>
      requireData(
        await brokerApi.GET("/api/v1/companies", {
          signal,
          params: { query: { page, size: pageSize, status } },
        }),
      ),
  });
  const selected = registrations.data?.items.find(
    (item) => item.companyId === selectedId,
  );

  return (
    <>
      <PageHeader
        title="기업 등록 승인"
        breadcrumbs={[{ label: "업무관리" }, { label: "기업 등록 승인" }]}
      />
      <section className="rounded-2xl border border-line bg-white p-5">
        <h2 className="mb-3 font-bold">기업 등록 신청 목록</h2>
        <label className="mb-3 block">
          등록 상태
          <select
            className="ml-2 rounded border border-line p-1"
            value={status ?? ""}
            onChange={(event) => {
              const value = event.target.value;
              setStatus(
                Object.hasOwn(statuses, value)
                  ? (value as keyof typeof statuses)
                  : undefined,
              );
              setPage(0);
              setSelectedId("");
            }}
          >
            <option value="">전체</option>
            {Object.entries(statuses).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        {registrations.isPending && (
          <p role="status">신청을 불러오는 중입니다.</p>
        )}
        {registrations.error && (
          <p role="alert">{registrations.error.message}</p>
        )}
        {registrations.data && (
          <>
            {registrations.data.items.length === 0 && (
              <p>조회할 신청이 없습니다.</p>
            )}
            <ul className="divide-y divide-line">
              {registrations.data.items.map((item) => (
                <li key={item.companyId}>
                  <button
                    type="button"
                    className="w-full py-3 text-left text-brand"
                    onClick={() => setSelectedId(item.companyId)}
                  >
                    {item.companyId} · {statuses[item.status]}
                  </button>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex gap-3">
              <button
                type="button"
                disabled={page === 0}
                onClick={() => setPage(page - 1)}
              >
                이전
              </button>
              <span>{page + 1} 페이지</span>
              <button
                type="button"
                disabled={
                  (page + 1) * pageSize >= registrations.data.totalCount
                }
                onClick={() => setPage(page + 1)}
              >
                다음
              </button>
            </div>
          </>
        )}
      </section>
      {selected && (
        <section className="mt-4 rounded-2xl border border-line bg-white p-5">
          <h2 className="font-bold">등록 신청 {selected.companyId}</h2>
          <p>{statuses[selected.status]}</p>
          {selected.status === "PENDING" && selected.requestedAt && (
            <CompanyDecision
              key={`${selected.companyId}:${selected.requestedAt}`}
              companyId={selected.companyId}
              requestedAt={selected.requestedAt}
            />
          )}
        </section>
      )}
    </>
  );
}
