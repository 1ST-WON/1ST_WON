import { useQuery, useQueryClient, queryOptions } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import {
  getPublication,
  listPublications,
  publicationKey,
  type PublicationDetail,
} from "@/features/offering-documents/api";
import { LISTING_STATUS_LABELS } from "@/features/listing-support/types";
import { tradingStatus } from "@/features/listing-support/api-status";
import { brokerApi } from "@/shared/api/browser-auth";
import { requireData } from "@/shared/api/require-data";
import type { components } from "@/shared/api/schema";
import Link from "@/shared/ui/Link";
import { PageHeader } from "@/shared/ui/PageHeader";
import {
  OPERATION_LABELS,
  REGISTRATION_LABELS,
  type OperationStatus,
  type RegistrationStatus,
} from "../types";
import { CreateSecurity, RegisterChain } from "./LiveSecurities";
import {
  InfoRows,
  RegistrationText,
  linkClass,
  panel,
  rowClass,
  th,
} from "./common";

const pageSize = 20;
const securitiesKey = ["broker-securities"] as const;
const registrationKey = ["broker-chain-registration"] as const;
const lifecycleLabels: Record<string, string> = {
  PREPARING: "준비 중",
  READY_FOR_ISSUANCE: "발행 대기",
  ISSUING: "발행 중",
  ISSUED: "발행 완료",
  CLOSING: "종료 중",
  REDEEMING: "소각 중",
  EXTINGUISHED: "소멸",
  CANCELLED: "취소",
};
const contractLabels: Record<string, string> = {
  IDENTITY_REGISTRY: "신원 레지스트리",
  IDENTITY_REGISTRY_STORAGE: "신원 레지스트리 저장소",
  TRUSTED_ISSUERS_REGISTRY: "신뢰 발급자 레지스트리",
  CLAIM_TOPICS_REGISTRY: "클레임 주제 레지스트리",
  COMPLIANCE: "규정 컨트랙트",
  INITIAL_ISSUANCE: "최초 발행 컨트랙트",
  TRADE_SETTLEMENT: "거래 결제 컨트랙트",
  FINAL_REDEMPTION: "최종 소각 컨트랙트",
};
const columns = [
  "상품번호",
  "상품명",
  "기업명",
  "종목코드",
  "생애주기",
  "거래 상태",
  "컨트랙트 등록",
];

function securityQuery(id: string) {
  return queryOptions({
    queryKey: [...securitiesKey, id],
    queryFn: async ({ signal }) =>
      requireData(
        await brokerApi.GET("/api/v1/securities/{id}", {
          signal,
          params: { path: { id } },
        }),
      ),
  });
}

function registrationQuery(id: string) {
  return queryOptions({
    queryKey: [...registrationKey, id],
    queryFn: async ({ signal }) => {
      const result = await brokerApi.GET(
        "/api/v1/securities/{id}/chain-registration",
        {
          signal,
          params: { path: { id } },
        },
      );
      if (
        result.response.status === 404 &&
        result.error &&
        "code" in result.error &&
        result.error.code === "COMMON-004"
      )
        return null;
      return requireData(result);
    },
    refetchInterval: (query) =>
      query.state.data?.status === "PENDING" ? 5000 : false,
  });
}

type Registration = components["schemas"]["ChainRegistrationResponse"];
type Offering = PublicationDetail & { offeringId: string };

function Status({ status }: { status: string }) {
  return Object.hasOwn(REGISTRATION_LABELS, status) ? (
    <RegistrationText status={status as RegistrationStatus} />
  ) : (
    <span>{status}</span>
  );
}

function ErrorNotice({ error, retry }: { error: Error; retry: () => void }) {
  return (
    <p
      role="alert"
      className="my-3 rounded-lg bg-red-50 p-3 text-small text-red-800"
    >
      {error.message}{" "}
      <button type="button" className="ml-2 underline" onClick={retry}>
        다시 조회
      </button>
    </p>
  );
}

function OfferingRow({
  offering,
  selectedId,
  page,
}: {
  offering: Offering;
  selectedId: string;
  page: number;
}) {
  const securityId = offering.settlement?.securityId ?? "";
  const security = useQuery({
    ...securityQuery(securityId),
    enabled: !!securityId,
  });
  const registration = useQuery({
    ...registrationQuery(securityId),
    enabled: !!securityId,
  });
  const selected = selectedId === offering.offeringId;
  const params = new URLSearchParams({ id: offering.offeringId });
  if (page > 0) params.set("page", String(page + 1));
  return (
    <tr className={rowClass(selected)}>
      <td className="px-3 py-3.5 tabular-nums">
        <Link
          href={`/chain-securities?${params}#detail`}
          aria-current={selected ? "true" : undefined}
          className={linkClass}
        >
          {offering.offeringId}
        </Link>
      </td>
      <td className="px-3 py-3.5 font-bold">{offering.title}</td>
      <td className="px-3 py-3.5">{offering.companyName}</td>
      <td className="px-3 py-3.5">{security.data?.securityCode}</td>
      <td className="px-3 py-3.5">
        {security.data
          ? lifecycleLabels[security.data.lifecycleStatus]
          : !securityId
            ? "종목 미생성"
            : ""}
      </td>
      <td className="px-3 py-3.5">
        {security.data
          ? LISTING_STATUS_LABELS[
              tradingStatus.fromApi(security.data.tradingStatus)
            ]
          : ""}
      </td>
      <td className="px-3 py-3.5">
        {registration.data ? (
          <Status status={registration.data.status} />
        ) : registration.data === null || !securityId ? (
          "미등록"
        ) : (
          ""
        )}
      </td>
    </tr>
  );
}

function RegistrationDetails({ registration }: { registration: Registration }) {
  const token = registration.registrations.find(
    (item) => item.contractType === "TOKEN",
  );
  const addresses = registration.registrations.filter(
    (item) => item.contractType !== "TOKEN",
  );
  return (
    <>
      <InfoRows
        rows={[
          ["확인 상태", <Status status={registration.status} />],
          [
            "작업 상태",
            OPERATION_LABELS[registration.operationStatus as OperationStatus] ??
              registration.operationStatus,
          ],
          ["토큰 주소", token?.contractAddress],
          [
            "컨트랙트 주소",
            <ul className="space-y-1">
              {addresses.map((item) => (
                <li key={item.registrationId}>
                  {contractLabels[item.contractType] ?? item.contractType}{" "}
                  <span className="block">{item.contractAddress}</span>
                </li>
              ))}
            </ul>,
          ],
          ["factorySalt", ""],
          ["생성 거래", token?.deploymentTxHash],
          ["설정 거래", ""],
          ["확인 블록", token?.verifiedBlockHash],
          ["등록", ""],
          [
            "작업",
            <Link
              href={`/chain-operations?op=${registration.operationId}#detail`}
              className="text-brand underline"
            >
              {registration.operationId}
            </Link>,
          ],
        ]}
      />
      {registration.status === "FAILED" && (
        <p
          role="alert"
          className="mt-3 rounded-xl bg-red-50 p-3 text-small text-red-800"
        >
          컨트랙트 검증에 실패했습니다. {registration.failureCode}
        </p>
      )}
    </>
  );
}

function Detail({ id }: { id: string }) {
  const client = useQueryClient();
  const publication = useQuery({
    queryKey: [...publicationKey, "chain-detail", id],
    queryFn: ({ signal }) => getPublication(id, signal, true),
  });
  const offering = publication.data;
  const securityId = offering?.settlement?.securityId ?? "";
  const security = useQuery({
    ...securityQuery(securityId),
    enabled: !!securityId,
  });
  const registration = useQuery({
    ...registrationQuery(securityId),
    enabled: !!securityId,
  });
  const createLink = offering?.settlement?._links?.createSecurity;
  const registerLink = security.data?._links?.registerChain;
  return (
    <section aria-label="종목 상세" className={panel}>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-baseline gap-3">
          <h2 className="text-title-lg font-bold">종목 상세</h2>
          <span className="text-small tabular-nums text-muted">
            {id} {offering?.title && `· ${offering.title}`}
          </span>
        </div>
        <div className="flex items-center gap-2">
          {offering?.offeringId &&
            !securityId &&
            createLink?.method === "POST" && (
              <CreateSecurity
                offering={{ ...offering, offeringId: offering.offeringId }}
                onCreated={() =>
                  client.invalidateQueries({ queryKey: publicationKey })
                }
              />
            )}
          {securityId &&
            registerLink &&
            (registration.data === null ||
              registration.data?.status === "FAILED") && (
              <RegisterChain
                key={securityId}
                securityId={securityId}
                onRegistered={async () => {
                  await Promise.all([
                    client.invalidateQueries({
                      queryKey: [...registrationKey, securityId],
                    }),
                    client.invalidateQueries({
                      queryKey: [...securitiesKey, securityId],
                    }),
                  ]);
                }}
              />
            )}
        </div>
      </header>
      {publication.isPending && (
        <p role="status" className="mt-4">
          공모 정보를 조회하는 중입니다.
        </p>
      )}
      {publication.error && (
        <ErrorNotice
          error={publication.error}
          retry={() => void publication.refetch()}
        />
      )}
      {offering && (
        <div className="mt-5 grid items-start gap-4 xl:grid-cols-2">
          <div>
            <h3 className="mb-2 text-lead font-bold">종목 정보</h3>
            {securityId && security.isPending && (
              <p role="status">종목 정보를 조회하는 중입니다.</p>
            )}
            {security.error && (
              <ErrorNotice
                error={security.error}
                retry={() => void security.refetch()}
              />
            )}
            <InfoRows
              rows={[
                [
                  "상품",
                  [offering.offeringId, offering.title]
                    .filter(Boolean)
                    .join(" · "),
                ],
                ["종목코드", security.data?.securityCode],
                ["종목명", security.data?.name],
                [
                  "생애주기",
                  security.data
                    ? lifecycleLabels[security.data.lifecycleStatus]
                    : !securityId
                      ? "종목 미생성"
                      : "",
                ],
                [
                  "거래 상태",
                  security.data
                    ? LISTING_STATUS_LABELS[
                        tradingStatus.fromApi(security.data.tradingStatus)
                      ]
                    : "",
                ],
                ["생성", ""],
              ]}
            />
          </div>
          <div>
            <h3 className="mb-2 text-lead font-bold">컨트랙트 등록</h3>
            {securityId && registration.isPending && (
              <p role="status">컨트랙트 등록 상태를 조회하는 중입니다.</p>
            )}
            {registration.error && (
              <ErrorNotice
                error={registration.error}
                retry={() => void registration.refetch()}
              />
            )}
            {registration.data && (
              <RegistrationDetails registration={registration.data} />
            )}
            {(!securityId || registration.data === null) && (
              <p className="rounded-xl bg-[#f4f6fa] px-4 py-10 text-center text-small text-muted">
                Owner 배포 결과를 등록하면 컨트랙트 확인 결과가 표시됩니다.
              </p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

export function SecuritiesWorkspace() {
  const [params, setParams] = useSearchParams();
  const suppliedPage = Number(params.get("page"));
  const page =
    Number.isSafeInteger(suppliedPage) && suppliedPage > 0
      ? suppliedPage - 1
      : 0;
  const offerings = useQuery({
    queryKey: [...publicationKey, "chain-list", page],
    queryFn: ({ signal }) =>
      listPublications(
        { page, size: pageSize, includeSettlement: true },
        signal,
      ),
  });
  const items = (offerings.data?.items ?? []).filter((item): item is Offering =>
    Boolean(item.offeringId),
  );
  const selectedId = params.get("id") || items[0]?.offeringId || "";
  const total = offerings.data?.totalCount ?? 0;
  function changePage(next: number) {
    const search = new URLSearchParams();
    if (next > 0) search.set("page", String(next + 1));
    setParams(search);
  }
  return (
    <>
      <PageHeader
        breadcrumbs={[
          { label: "홈", href: "/" },
          { label: "토큰·체인" },
          { label: "종목·컨트랙트 등록" },
        ]}
        title="종목·컨트랙트 등록"
        description="업무 종목을 만들고 Owner가 배포한 컨트랙트를 등록합니다."
      />
      <section
        aria-label="종목 목록"
        className="rounded-2xl border border-line bg-white px-4 py-5 shadow-card"
      >
        <h2 className="flex items-baseline gap-3 px-3 text-title font-bold">
          종목 목록
          <span className="text-small font-normal text-muted">
            총 {total}건
          </span>
        </h2>
        {offerings.isPending && (
          <p role="status" className="px-3 py-10">
            공모 목록을 조회하는 중입니다.
          </p>
        )}
        {offerings.error && (
          <ErrorNotice
            error={offerings.error}
            retry={() => void offerings.refetch()}
          />
        )}
        {offerings.data && items.length === 0 && (
          <p className="py-20 text-center text-body text-muted">
            조회할 공모가 없습니다.
          </p>
        )}
        {items.length > 0 && (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[960px] text-small">
              <thead>
                <tr className="bg-[#f1f4f9] text-muted">
                  {columns.map((column) => (
                    <th key={column} scope="col" className={`${th} text-left`}>
                      {column}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {items.map((offering) => (
                  <OfferingRow
                    key={offering.offeringId}
                    offering={offering}
                    selectedId={selectedId}
                    page={page}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
        {offerings.data && (
          <div className="mt-4 flex items-center justify-end gap-3 text-small">
            <button
              type="button"
              className="rounded-lg border border-line px-3 py-1.5 disabled:opacity-40"
              disabled={page === 0}
              onClick={() => changePage(page - 1)}
            >
              이전
            </button>
            <span>
              {page + 1} / {Math.max(1, Math.ceil(total / pageSize))}
            </span>
            <button
              type="button"
              className="rounded-lg border border-line px-3 py-1.5 disabled:opacity-40"
              disabled={(page + 1) * pageSize >= total}
              onClick={() => changePage(page + 1)}
            >
              다음
            </button>
          </div>
        )}
      </section>
      <div id="detail" aria-hidden className="-mt-5 h-0 scroll-mt-20" />
      {selectedId ? (
        <Detail key={selectedId} id={selectedId} />
      ) : (
        <section className="flex min-h-[200px] items-center justify-center rounded-2xl border border-line bg-white text-body text-muted shadow-card">
          목록에서 상품을 선택하면 상세가 표시됩니다.
        </section>
      )}
    </>
  );
}

export function ChainWorkspaceSkeleton() {
  return (
    <>
      <div className="h-[100px] animate-pulse rounded-2xl bg-white/60" />
      <div className="h-[260px] animate-pulse rounded-2xl border border-line bg-white shadow-card" />
      <div className="h-[420px] animate-pulse rounded-2xl border border-line bg-white shadow-card" />
    </>
  );
}
