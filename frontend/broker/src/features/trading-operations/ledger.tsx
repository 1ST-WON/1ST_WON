import { useQuery } from "@tanstack/react-query";
import { brokerApi } from "@/shared/api/browser-auth";
import { requireData } from "@/shared/api/require-data";
import { inputClass } from "@/shared/ui/form";
import {
  Action,
  Detail,
  Fields,
  operationKey,
  pageSize,
  QueryContent,
  queryProps,
  reasonInput,
  Section,
  useWorkspace,
  Workspace,
} from "./workspace";

const statuses = {
  OPEN: "접수",
  INVESTIGATING: "확인 중",
  RETRY_PENDING: "재처리 대기",
  RESOLVED: "해결",
  ON_HOLD: "보류",
};

function mismatchReason(value: unknown) {
  if (!value || typeof value !== "object" || !("reason" in value)) return "";
  return typeof value.reason === "string" ? value.reason : "";
}

function CaseDetails({ id }: { id: string }) {
  const query = useQuery({
    queryKey: [...operationKey, "reconciliation-case", id],
    queryFn: async () =>
      requireData(
        await brokerApi.GET("/api/v1/reconciliation-cases/{id}", {
          params: { path: { id } },
        }),
      ),
    refetchInterval: (query) =>
      query.state.data?.status === "RETRY_PENDING" ? 5000 : false,
  });
  const item = query.data;
  return (
    <Detail
      title="원장 처리 상세"
      actions={
        item?._links?.retry && (
          <Action
            label="재처리"
            inputs={[reasonInput(1000, "재처리 사유")]}
            run={async ({ reason }, key) =>
              requireData(
                await brokerApi.POST(
                  "/api/v1/reconciliation-cases/{id}/retries",
                  {
                    params: {
                      path: { id },
                      header: { "Idempotency-Key": key },
                    },
                    body: { reason: reason.trim() },
                  },
                ),
              )
            }
          />
        )
      }
    >
      <QueryContent {...queryProps(query)}>
        {item && (
          <div className="grid gap-4 lg:grid-cols-2">
            <Section title="처리 건 정보">
              <Fields
                rows={[
                  ["처리 건", item.caseId],
                  ["구분", item.operationType],
                  ["종목", item.securityCode],
                  ["업무 요청 ID", item.operationId],
                  ["오류 코드", item.differenceCode],
                  ["상태", statuses[item.status]],
                ]}
              />
            </Section>
            <Section title="영향 계좌">
              <Fields rows={[["영향 계좌", ""]]} />
            </Section>
            <Section title="원 처리 결과">
              <Fields rows={[["사유", mismatchReason(item.mismatchDetails)]]} />
            </Section>
            <Section title="재처리 시도">
              <Fields
                rows={[
                  ["현재 처리상태", statuses[item.status]],
                  ["최근 조치", item.action],
                ]}
              />
            </Section>
            <Section title="예외 보정">
              <Fields rows={[["보정 결과", ""]]} />
            </Section>
            <Section title="처리 이력">
              <Fields rows={[["최근 조치", item.action]]} />
            </Section>
          </div>
        )}
      </QueryContent>
    </Detail>
  );
}

export function LedgerScreen() {
  const workspace = useWorkspace();
  const status = Object.hasOwn(statuses, workspace.status)
    ? (workspace.status as keyof typeof statuses)
    : undefined;
  const txHash = workspace.params.get("txHash") ?? "";
  const query = useQuery({
    queryKey: [
      ...operationKey,
      "reconciliation-cases",
      workspace.page,
      status,
      txHash,
    ],
    queryFn: async () =>
      requireData(
        await brokerApi.GET("/api/v1/reconciliation-cases", {
          params: {
            query: {
              page: workspace.page,
              size: pageSize,
              status,
              txHash: txHash || undefined,
            },
          },
        }),
      ),
    refetchInterval: (query) =>
      query.state.data?.items.some((item) => item.status === "RETRY_PENDING")
        ? 5000
        : false,
  });
  const selectedId = workspace.id || query.data?.items[0]?.caseId || "";
  return (
    <Workspace
      title="원장 실패·불일치 및 재처리 관리"
      group="원장관리"
      listTitle="원장 처리 목록"
      statuses={statuses}
      filters={
        <form
          key={txHash}
          className="flex flex-wrap gap-3 rounded-2xl border border-line bg-white p-4"
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            workspace.update({
              txHash: String(form.get("txHash") ?? "").trim(),
              page: "",
              id: "",
            });
          }}
        >
          <input
            name="txHash"
            aria-label="트랜잭션 해시"
            placeholder="트랜잭션 해시"
            pattern="0x[0-9a-fA-F]{64}"
            defaultValue={txHash}
            className={inputClass}
          />
          <button
            type="submit"
            className="rounded-lg bg-brand px-4 py-2 font-bold text-white"
          >
            검색
          </button>
        </form>
      }
      columns={[
        "처리 건",
        "구분",
        "종목",
        "업무 요청 ID",
        "오류 코드",
        "사유",
        "처리상태",
        "감지일시",
      ]}
      rows={(query.data?.items ?? []).map((item) => ({
        id: item.caseId,
        cells: [
          item.caseId,
          item.operationType,
          item.securityCode,
          item.operationId,
          item.differenceCode,
          mismatchReason(item.mismatchDetails),
          statuses[item.status],
          "",
        ],
      }))}
      total={query.data?.totalCount ?? 0}
      {...queryProps(query)}
      workspace={workspace}
      selectedId={selectedId}
    >
      {selectedId && <CaseDetails key={selectedId} id={selectedId} />}
    </Workspace>
  );
}
