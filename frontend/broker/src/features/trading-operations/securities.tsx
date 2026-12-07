import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { brokerApi } from "@/shared/api/browser-auth";
import { requireData } from "@/shared/api/require-data";
import { WorkspaceTable, WorkspaceTabs } from "@/shared/ui/WorkspacePanels";
import {
  Action,
  button,
  dateFilter,
  Detail,
  type FilterField,
  Fields,
  operationKey,
  pageSize,
  Pager,
  QueryContent,
  queryProps,
  reasonInput,
  SearchFilters,
  Section,
  Status,
  time,
  txHashInput,
  units,
  useWorkspace,
  Workspace,
} from "./workspace";

const life = {
  PREPARING: "준비 중",
  READY_FOR_ISSUANCE: "발행 대기",
  ISSUING: "발행 중",
  ISSUED: "발행 완료",
  CLOSING: "종료 준비",
  REDEEMING: "소멸 중",
  EXTINGUISHED: "소멸 완료",
  CANCELLED: "취소",
};
const trading = {
  NOT_OPEN: "거래 전",
  OPEN: "거래 가능",
  SUSPENDED: "거래 정지",
  CLOSED: "거래 종료",
};

export async function getSecurity(id: string) {
  return requireData(
    await brokerApi.GET("/api/v1/securities/{id}", {
      params: { path: { id } },
    }),
  );
}

const securityFilters: FilterField[] = [
  { name: "code", label: "종목코드", maxLength: 100 },
  { name: "name", label: "종목명", maxLength: 200 },
];
const listingFilters: FilterField[] = [
  ...securityFilters,
  { name: "from", label: "거래 가능 전환 시작일", type: "date" },
  { name: "to", label: "거래 가능 전환 종료일", type: "date" },
];

async function listSecurities(
  mode: Mode,
  page: number,
  status: string,
  params: URLSearchParams,
) {
  return requireData(
    await brokerApi.GET("/api/v1/securities", {
      params: {
        query: {
          page,
          size: pageSize,
          securityCode: params.get("code") || undefined,
          name: params.get("name") || undefined,
          ...dateFilter(params),
          tradingStatus:
            mode === "listing" && Object.hasOwn(trading, status)
              ? (status as keyof typeof trading)
              : undefined,
          lifecycleStatus:
            mode !== "listing" && Object.hasOwn(life, status)
              ? (status as keyof typeof life)
              : undefined,
        },
      },
    }),
  );
}

type Security = Awaited<ReturnType<typeof getSecurity>>;
type Mode = "listing" | "rights" | "closure";

const layouts = {
  listing: {
    title: "거래지원 및 종목 관리",
    group: "거래·정산",
    listTitle: "종목 목록",
    columns: [
      "종목코드",
      "종목명",
      "기업명",
      "기초자산 유형",
      "거래소구분",
      "거래상태",
      "거래 가능 전환일",
    ],
    cells: (s: Security) => [
      s.securityCode,
      s.name,
      "",
      "",
      "",
      <Status
        key="status"
        value={s.tradingStatus}
        label={trading[s.tradingStatus]}
      />,
      time(s.tradingOpenedAt),
    ],
  },
  rights: {
    title: "발행증권 및 권리자 관리",
    group: "권리·사업관리",
    listTitle: "발행증권 목록",
    columns: [
      "종목코드",
      "상품명",
      "기업명",
      "최초 발행량",
      "유효량",
      "누적 소멸량",
      "권리자 수",
      "대사 상태",
      "증권 상태",
    ],
    cells: (s: Security) => [
      s.securityCode,
      s.name,
      "",
      units(s.issuedQuantity),
      units(s.activeQuantity),
      units(s.extinguishedQuantity),
      s.holderCount,
      "",
      life[s.lifecycleStatus],
    ],
  },
  closure: {
    title: "사업 종료 및 권리 소멸 관리",
    group: "권리·사업관리",
    listTitle: "종료 대상 목록",
    columns: [
      "종목코드",
      "상품명",
      "기업명",
      "최초 발행량",
      "유효량",
      "종목 상태",
      "종료 상태",
      "종료 대기 진입",
    ],
    cells: (s: Security) => [
      s.securityCode,
      s.name,
      "",
      units(s.issuedQuantity),
      units(s.activeQuantity),
      life[s.lifecycleStatus],
      <Status key="closeout" value={s.closeoutStatus} />,
      "",
    ],
  },
};

function ListingDetails({ security: s }: { security: Security }) {
  const id = s.securityId;
  const expectedVersion = s.version;
  const controls = [
    {
      path: "/api/v1/securities/{id}/trading-suspensions",
      label: "거래 정지",
      enabled: s._links?.suspend,
    },
    {
      path: "/api/v1/securities/{id}/trading-resumptions",
      label: "거래 재개",
      enabled: s._links?.resume,
    },
  ] as const;
  return (
    <Detail
      title="종목 상세"
      actions={
        <>
          {s._links?.activate && (
            <Action
              label="거래 가능 전환"
              inputs={[
                {
                  name: "supportReference",
                  label: "거래 지원 승인 참조",
                  validate: z.string().trim().min(1).max(200),
                },
              ]}
              run={async ({ supportReference }, key) =>
                requireData(
                  await brokerApi.POST(
                    "/api/v1/securities/{id}/trading-activations",
                    {
                      params: {
                        path: { id },
                        header: { "Idempotency-Key": key },
                      },
                      body: {
                        expectedVersion,
                        supportReference: supportReference.trim(),
                      },
                    },
                  ),
                )
              }
            />
          )}
          {controls.map(
            ({ path, label, enabled }) =>
              enabled && (
                <Action
                  key={path}
                  label={label}
                  inputs={[reasonInput(500)]}
                  run={async ({ reason }, key) =>
                    requireData(
                      await brokerApi.POST(path, {
                        params: {
                          path: { id },
                          header: { "Idempotency-Key": key },
                        },
                        body: { expectedVersion, reason: reason.trim() },
                      }),
                    )
                  }
                />
              ),
          )}
        </>
      }
    >
      <WorkspaceTabs
        tabs={[
          {
            label: "기본정보",
            content: (
              <Fields
                rows={[
                  ["종목코드", s.securityCode],
                  ["종목명", s.name],
                  ["기업명", ""],
                  ["기초자산 유형", ""],
                ]}
              />
            ),
          },
          {
            label: "거래정보",
            content: (
              <Fields
                rows={[
                  ["거래상태", trading[s.tradingStatus]],
                  ["거래 가능 전환일", time(s.tradingOpenedAt)],
                ]}
              />
            ),
          },
          {
            label: "시장정보",
            content: (
              <Fields
                rows={[
                  ["거래소구분", ""],
                  ["기준가", ""],
                ]}
              />
            ),
          },
          {
            label: "종목정보",
            content: (
              <Fields
                rows={[
                  ["종목 상태", life[s.lifecycleStatus]],
                  ["최초 발행량", units(s.issuedQuantity)],
                ]}
              />
            ),
          },
          {
            label: "관리이력",
            content: (
              <Fields rows={[["거래 가능 전환일", time(s.tradingOpenedAt)]]} />
            ),
          },
        ]}
      />
    </Detail>
  );
}

function Positions({ id }: { id: string }) {
  const [page, setPage] = useState(0);
  const query = useQuery({
    queryKey: [...operationKey, "positions", id, page],
    queryFn: async () =>
      requireData(
        await brokerApi.GET("/api/v1/securities/{id}/positions", {
          params: { path: { id }, query: { page, size: pageSize } },
        }),
      ),
  });
  return (
    <QueryContent {...queryProps(query)}>
      <WorkspaceTable
        columns={["계좌 ID", "확정수량", "예약수량"]}
        rows={(query.data?.items ?? []).map((item) => ({
          id: item.accountId,
          cells: [
            item.accountId,
            units(item.confirmedQuantity),
            units(item.reservedQuantity),
          ],
        }))}
      />
      <Pager page={page} total={query.data?.totalCount ?? 0} change={setPage} />
    </QueryContent>
  );
}

function RightsHistory({ id }: { id: string }) {
  const [page, setPage] = useState(0);
  const query = useQuery({
    queryKey: [...operationKey, "rights-events", id, page],
    queryFn: async () =>
      requireData(
        await brokerApi.GET("/api/v1/securities/{id}/rights-events", {
          params: { path: { id }, query: { page, size: pageSize } },
        }),
      ),
  });
  return (
    <QueryContent {...queryProps(query)}>
      <WorkspaceTable
        columns={["이력 ID", "증감 수량", "txHash", "기록 시각"]}
        rows={(query.data?.items ?? []).map((item) => ({
          id: item.eventId,
          cells: [
            item.eventId,
            units(item.signedQuantityDelta),
            item.txHash ?? "",
            time(item.recordedAt),
          ],
        }))}
      />
      <Pager page={page} total={query.data?.totalCount ?? 0} change={setPage} />
    </QueryContent>
  );
}

function RightsDetails({ security: s }: { security: Security }) {
  return (
    <Detail title="발행증권 상세">
      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="수량 현황">
          <Fields
            rows={[
              ["최초 발행량", units(s.issuedQuantity)],
              ["유효량", units(s.activeQuantity)],
              ["누적 소멸량", units(s.extinguishedQuantity)],
              ["권리자 수", s.holderCount],
            ]}
          />
        </Section>
        <Section title="정합성">
          <Fields
            rows={[
              ["대사 상태", ""],
              ["증권 상태", life[s.lifecycleStatus]],
            ]}
          />
        </Section>
        <Section title="보유 분포">
          <Fields rows={[["확정 계좌 잔고 합계", units(s.activeQuantity)]]} />
        </Section>
        <Section title="권리자 목록">
          <Positions id={s.securityId} />
        </Section>
        <Section title="권리 변동 이력">
          <RightsHistory id={s.securityId} />
        </Section>
      </div>
    </Detail>
  );
}

function CloseoutDetails({ security: s }: { security: Security }) {
  const id = s.closeoutId ?? "";
  const status = useQuery({
    queryKey: [...operationKey, "closeout", id],
    enabled: !!id,
    queryFn: async () =>
      requireData(
        await brokerApi.GET("/api/v1/closeouts/{id}", {
          params: { path: { id } },
        }),
      ),
    refetchInterval: (query) =>
      ["PREPARING", "PAUSING", "REDEEMING", "RECONCILING"].includes(
        query.state.data?.status ?? "",
      )
        ? 5000
        : false,
  });
  const data = status.data;
  const [manifestError, setManifestError] = useState<Error | null>(null);
  const [downloading, setDownloading] = useState(false);
  async function downloadManifest() {
    setManifestError(null);
    setDownloading(true);
    try {
      const manifest = requireData(
        await brokerApi.GET("/api/v1/closeouts/{id}/manifest", {
          params: { path: { id } },
        }),
      );
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(manifest, null, 2)], {
          type: "application/json",
        }),
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = `closeout-${id}.json`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      setManifestError(
        error instanceof Error
          ? error
          : new Error("승인 명세서를 조회할 수 없습니다."),
      );
    } finally {
      setDownloading(false);
    }
  }
  return (
    <Detail
      title="사업 종료 상세"
      actions={
        <>
          {s._links?.closeout && (
            <Action
              label="종료 대기 진입"
              run={async (_, key) =>
                requireData(
                  await brokerApi.POST("/api/v1/securities/{id}/closeouts", {
                    params: {
                      path: { id: s.securityId },
                      header: { "Idempotency-Key": key },
                    },
                    body: { expectedVersion: s.version },
                  }),
                )
              }
            />
          )}
          {data?._links?.manifest && (
            <button
              type="button"
              className={button}
              disabled={downloading}
              onClick={() => void downloadManifest()}
            >
              승인 명세서 다운로드
            </button>
          )}
          {data?._links?.approve && (
            <Action
              label="Owner 승인 등록"
              inputs={[txHashInput]}
              run={async ({ txHash }, key) =>
                requireData(
                  await brokerApi.POST(
                    "/api/v1/closeouts/{id}/owner-approvals",
                    {
                      params: {
                        path: { id },
                        header: { "Idempotency-Key": key },
                      },
                      body: { txHash },
                    },
                  ),
                )
              }
            />
          )}
        </>
      }
    >
      {manifestError && (
        <QueryContent
          loading={false}
          error={manifestError}
          retry={() => void downloadManifest()}
        >
          {null}
        </QueryContent>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="종료 대상">
          <Fields
            rows={[
              ["종목코드", s.securityCode],
              ["상품명", s.name],
              ["최초 발행량", units(s.issuedQuantity)],
              ["유효량", units(s.activeQuantity)],
              ["종목 상태", life[s.lifecycleStatus]],
            ]}
          />
        </Section>
        <Section title="종료 단계">
          <QueryContent
            {...queryProps(status)}
            loading={!!id && status.isPending}
          >
            <Fields
              rows={[
                ["종료 작업 ID", id],
                ["종료 상태", data?.status ?? s.closeoutStatus],
              ]}
            />
          </QueryContent>
        </Section>
        <Section title="권리 소멸 전 확인">
          <Fields
            rows={[
              ["차단 사유", data?.blockers.join(", ")],
              ["승인 명세서 해시", data?.statementHash],
            ]}
          />
        </Section>
        <Section title="소멸·대사 결과">
          <Fields rows={[["누적 소멸량", units(s.extinguishedQuantity)]]} />
        </Section>
        <Section title="처리 이력">
          <WorkspaceTable
            columns={["작업 ID"]}
            rows={(data?.operations ?? []).map((operation) => ({
              id: operation,
              cells: [operation],
            }))}
          />
        </Section>
      </div>
    </Detail>
  );
}

function SecurityDetails({ id, mode }: { id: string; mode: Mode }) {
  const query = useQuery({
    queryKey: [...operationKey, "security", id],
    queryFn: () => getSecurity(id),
  });
  const security = query.data;
  return (
    <QueryContent {...queryProps(query)}>
      {security &&
        (mode === "listing" ? (
          <ListingDetails security={security} />
        ) : mode === "rights" ? (
          <RightsDetails security={security} />
        ) : (
          <CloseoutDetails security={security} />
        ))}
    </QueryContent>
  );
}

export function SecuritiesScreen({ mode }: { mode: Mode }) {
  const workspace = useWorkspace();
  const query = useQuery({
    queryKey: [
      ...operationKey,
      "securities",
      mode,
      workspace.page,
      workspace.status,
      ...listingFilters.map(({ name }) => workspace.params.get(name)),
    ],
    queryFn: () =>
      listSecurities(mode, workspace.page, workspace.status, workspace.params),
  });
  const selectedId = workspace.id || query.data?.items[0]?.securityId || "";
  const { cells, ...layout } = layouts[mode];
  return (
    <Workspace
      {...layout}
      statuses={mode === "listing" ? trading : life}
      filters={
        <SearchFilters
          fields={mode === "listing" ? listingFilters : securityFilters}
          workspace={workspace}
        />
      }
      rows={(query.data?.items ?? []).map((item) => ({
        id: item.securityId,
        cells: cells(item),
      }))}
      total={query.data?.totalCount ?? 0}
      {...queryProps(query)}
      workspace={workspace}
      selectedId={selectedId}
    >
      {selectedId && (
        <SecurityDetails key={selectedId} id={selectedId} mode={mode} />
      )}
    </Workspace>
  );
}
