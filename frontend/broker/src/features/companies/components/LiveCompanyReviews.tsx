import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { useSearchParams } from "react-router-dom";
import { z } from "zod";
import { brokerApi } from "@/shared/api/browser-auth";
import { requireData } from "@/shared/api/require-data";
import { PageHeader } from "@/shared/ui/PageHeader";
import { Badge } from "@/shared/ui/Badge";
import {
  WorkspaceStatusTabs,
  WorkspaceTable,
  WorkspaceTabs,
} from "@/shared/ui/WorkspacePanels";
import { OfferingFields } from "@/features/offering-documents/components";
import { formatKstDateTime } from "@/shared/lib/datetime";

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
const companyDocumentLabels = {
  BUSINESS_REGISTRATION: "사업자등록증",
  CORPORATE_REGISTRY: "법인등기부등본",
  FINANCIAL_STATEMENT: "재무제표",
  OTHER: "기타",
};
const pageSize = 20;
const receiptKey = (id: string, requestedAt?: string | null) =>
  `${id}:${requestedAt ?? ""}`;

function CompanyDecision({
  companyId,
  requestedAt,
  onAccepted,
}: {
  companyId: string;
  requestedAt: string;
  onAccepted: (key: string) => void;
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
      onAccepted(receiptKey(companyId, requestedAt));
      void queryClient.invalidateQueries({
        queryKey: ["company-registrations"],
      });
    },
  });
  const failure = mutation.error;
  const status = failure && "status" in failure ? failure.status : undefined;
  const retry =
    failure &&
    (status === undefined || (typeof status === "number" && status >= 500))
      ? mutation.variables
      : undefined;

  if (retry) {
    return (
      <div className="space-y-2">
        <p role="alert">{failure?.message}</p>
        <button
          className="text-brand underline"
          type="button"
          onClick={() => mutation.mutate(retry)}
        >
          같은 요청 다시 보내기
        </button>
      </div>
    );
  }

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
        disabled={mutation.isPending || mutation.isSuccess || status === 403}
      >
        {mutation.isPending ? "처리 중…" : "확정"}
      </button>
    </form>
  );
}

export function LiveCompanyReviews() {
  const [params, setParams] = useSearchParams();
  const [page, setPage] = useState(0);
  const selectedId = params.get("id");
  const [receipts, setReceipts] = useState(() => new Set<string>());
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
    refetchInterval: ({ state }) =>
      !state.error &&
      state.data?.items.some(
        (item) =>
          item.status === "PENDING" &&
          receipts.has(receiptKey(item.companyId, item.requestedAt)),
      )
        ? 5000
        : false,
  });
  const currentId = selectedId || registrations.data?.items[0]?.companyId || "";
  const listed = registrations.data?.items.find(
    (item) => item.companyId === currentId,
  );
  const detail = useQuery({
    queryKey: ["company-registrations", "detail", currentId],
    enabled: Boolean(currentId),
    queryFn: async ({ signal }) =>
      requireData(
        await brokerApi.GET("/api/v1/companies/{id}", {
          signal,
          params: { path: { id: currentId } },
        }),
      ),
  });
  const selected =
    listed ??
    (detail.data && {
      ...detail.data,
      requestedAt:
        detail.data.status === "PENDING" ? detail.data.updatedAt : null,
      decidedAt:
        detail.data.status === "PENDING" ? null : detail.data.updatedAt,
    });
  const awaitingIssuer = Boolean(
    selected &&
    receipts.has(receiptKey(selected.companyId, selected.requestedAt)),
  );

  function choose(id: string) {
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (id) next.set("id", id);
      else next.delete("id");
      return next;
    });
  }

  return (
    <>
      <PageHeader
        title="기업 등록 승인"
        breadcrumbs={[{ label: "업무관리" }, { label: "기업 등록 승인" }]}
      />
      <WorkspaceStatusTabs
        labels={statuses}
        value={status ?? ""}
        onChange={(value) => {
          setStatus(
            Object.hasOwn(statuses, value)
              ? (value as keyof typeof statuses)
              : undefined,
          );
          setPage(0);
          choose("");
        }}
      />
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(380px,0.85fr)_minmax(0,2fr)]">
        <section className="rounded-2xl border border-line bg-white p-5 shadow-card">
          <h2 className="mb-3 font-bold">기업 등록 신청 목록</h2>
          {registrations.isPending && (
            <p role="status">신청을 불러오는 중입니다.</p>
          )}
          {registrations.error && (
            <p role="alert">{registrations.error.message}</p>
          )}
          {registrations.data && (
            <>
              <WorkspaceTable
                columns={["신청번호", "기업명", "담당자", "제출일"]}
                rows={registrations.data.items.map((item) => ({
                  id: item.companyId,
                  cells: [
                    item.companyId,
                    item.name ?? "",
                    "",
                    item.requestedAt ? formatKstDateTime(item.requestedAt) : "",
                  ],
                }))}
                selectedId={currentId}
                onSelect={choose}
              />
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
        <section className="space-y-3 rounded-2xl border border-line bg-white p-5 shadow-card">
          <h2 className="font-bold">기업 등록 상세</h2>
          {!currentId && <p>목록에서 신청을 선택해 주세요.</p>}
          {currentId && detail.isPending && (
            <p role="status">등록 상세를 불러오는 중입니다.</p>
          )}
          {detail.error && <p role="alert">{detail.error.message}</p>}
          {selected && !registrations.error && !detail.error && (
            <>
              {selected.name && (
                <h3 className="text-title font-bold">{selected.name}</h3>
              )}
              <Badge>{statuses[selected.status]}</Badge>
              <WorkspaceTabs
                key={currentId}
                tabs={[
                  {
                    label: "기본정보",
                    content: (
                      <OfferingFields
                        rows={[
                          ["기업 ID", selected.companyId],
                          ["기업명", selected.name],
                          ["사업자등록번호", detail.data?.businessNumber ?? ""],
                          ["대표자명", ""],
                          ["담당자", ""],
                          ["연락처", ""],
                          [
                            "요청 시각",
                            selected.requestedAt
                              ? formatKstDateTime(selected.requestedAt)
                              : null,
                          ],
                          [
                            "결정 시각",
                            selected.decidedAt
                              ? formatKstDateTime(selected.decidedAt)
                              : null,
                          ],
                        ]}
                      />
                    ),
                  },
                  {
                    label: "제출 서류",
                    content: detail.data && (
                      <WorkspaceTable
                        columns={["서류 종류", "버전", "제출 시각"]}
                        rows={detail.data.documents.map((document) => ({
                          id: document.documentId,
                          cells: [
                            companyDocumentLabels[document.documentType],
                            document.version,
                            formatKstDateTime(document.uploadedAt),
                          ],
                        }))}
                      />
                    ),
                  },
                  {
                    label: "검토 체크리스트",
                    content: (
                      <OfferingFields rows={[["검토 체크리스트", ""]]} />
                    ),
                  },
                  {
                    label: "이력",
                    content: detail.data?.history.length ? (
                      <ul className="space-y-2">
                        {detail.data.history.map((item) => (
                          <li key={item.requestedAt}>
                            {statuses[item.decision]} ·{" "}
                            {formatKstDateTime(item.decidedAt)}
                            {item.reason && (
                              <p className="text-muted">{item.reason}</p>
                            )}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p>조회할 승인·반려 이력이 없습니다.</p>
                    ),
                  },
                ]}
              />
              {selected.status === "PENDING" && awaitingIssuer && (
                <p role="status">
                  등록 결정을 접수했습니다. Issuer 반영을 기다리는 중입니다.
                </p>
              )}
              {selected.status === "PENDING" &&
                selected.requestedAt &&
                !awaitingIssuer && (
                  <CompanyDecision
                    key={`${selected.companyId}:${selected.requestedAt}`}
                    companyId={selected.companyId}
                    requestedAt={selected.requestedAt}
                    onAccepted={(key) =>
                      setReceipts((current) => new Set([...current, key]))
                    }
                  />
                )}
            </>
          )}
        </section>
      </div>
    </>
  );
}
