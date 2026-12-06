import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import {
  getPublication,
  listPublications,
  publicationKey,
  type PublicationDetail,
} from "@/features/offering-documents/api";
import { panelClass } from "@/features/offering-documents/components";
import { pageSize } from "@/features/offering-documents/hooks";
import { Badge } from "@/shared/ui/Badge";
import { PageHeader } from "@/shared/ui/PageHeader";
import { inputClass } from "@/shared/ui/form";
import { formatQuantityPercent } from "@/shared/lib/money";
import {
  WorkspaceStatusTabs,
  WorkspaceTable,
} from "@/shared/ui/WorkspacePanels";
import {
  label,
  securityType,
  stageStatus,
  stageStatuses,
  stages,
  subscriptionAmount,
  time,
  units,
  won,
  type Stage,
} from "./model";
import { SettlementDetails } from "./SettlementDetails";

const columns: Record<Stage, string[]> = {
  subscription: [
    "상품번호",
    "상품명",
    "기업명",
    "증권 유형",
    "공모 모집금액",
    "누적 청약금액",
    "달성률",
    "청약 기간",
    "청약 상태",
  ],
  allocation: [
    "상품번호",
    "기업명",
    "상품명",
    "청약상태",
    "모집률",
    "배정상태",
    "청약마감일",
  ],
  payment: [
    "상품번호",
    "기업명",
    "상품명",
    "모집좌수",
    "배정좌수",
    "납입금액",
    "환불금액",
    "처리상태",
    "배정확정일",
  ],
  registration: [
    "상품번호",
    "상품명",
    "기업명",
    "신고서 유형",
    "등록 상태",
    "등록일",
    "전자등록번호",
  ],
  issuance: [
    "상품번호",
    "상품명",
    "기업명",
    "증권 유형",
    "발행 좌수",
    "토큰 표준",
    "발행 상태",
    "발행일",
    "담당자",
  ],
  payout: [
    "상품번호",
    "기업명",
    "상품명",
    "배정확정일",
    "조달금액(모집금액)",
    "지급예정일",
    "지급상태",
  ],
};

function cells(stage: Stage, data: PublicationDetail): ReactNode[] {
  const progress = data.settlement;
  const id = data.offeringId ?? "";
  const title = data.title ?? "";
  const company = data.companyName ?? "";
  const status = stageStatus(stage, progress);
  const badge = status ? <Badge>{label(status)}</Badge> : "";
  const closing = time(data.closesAt);
  const requestedRate =
    progress?.requestedQuantity && data.targetQuantity
      ? formatQuantityPercent(progress.requestedQuantity, data.targetQuantity)
      : "";
  const validRate =
    progress?.allocation?.validQuantity && data.targetQuantity
      ? formatQuantityPercent(
          progress.allocation.validQuantity,
          data.targetQuantity,
        )
      : "";
  switch (stage) {
    case "subscription":
      return [
        id,
        title,
        company,
        securityType(data),
        won(data.offeringAmount),
        subscriptionAmount(data, progress?.requestedQuantity),
        requestedRate,
        [time(data.opensAt), closing].filter(Boolean).join(" ~ "),
        badge,
      ];
    case "allocation":
      return [
        id,
        company,
        title,
        label(progress?.subscriptionStatus),
        validRate,
        badge,
        closing,
      ];
    case "payment":
      return [
        id,
        company,
        title,
        units(data.targetQuantity),
        units(progress?.allocation?.allocatedTotal),
        subscriptionAmount(data, progress?.payment?.validPaidQuantity),
        won(progress?.payment?.refundedAmount),
        badge,
        "",
      ];
    case "registration":
      return [
        id,
        title,
        company,
        "",
        badge,
        "",
        progress?.registrationReference ?? "",
      ];
    case "issuance":
      return [
        id,
        title,
        company,
        securityType(data),
        units(progress?.registration?.approvedQuantity),
        "",
        badge,
        time(progress?.issuance?.issuedAt),
        "",
      ];
    case "payout":
      return [
        id,
        company,
        title,
        "",
        won(progress?.payout?.grossAmount ?? data.offeringAmount),
        "",
        badge,
      ];
  }
}

function matches(value: string | null | undefined, filter: string) {
  return (
    !filter ||
    value?.toLocaleLowerCase().includes(filter.trim().toLocaleLowerCase())
  );
}

function SelectedOffering({ id, stage }: { id: string; stage: Stage }) {
  const detail = useQuery({
    queryKey: [...publicationKey, "settlement-detail", id],
    queryFn: ({ signal }) => getPublication(id, signal, true),
    refetchInterval: ({ state }) => {
      const status = state.data?.settlement?.issuance?.status;
      return !state.error &&
        (status === "PROCESSING" || status === "RECONCILING")
        ? 5000
        : false;
    },
  });
  if (detail.isPending)
    return (
      <p className={panelClass} role="status">
        상세 정보를 불러오는 중입니다.
      </p>
    );
  if (detail.error)
    return (
      <p className={panelClass} role="alert">
        {detail.error.message}
      </p>
    );
  return <SettlementDetails stage={stage} data={detail.data} />;
}

export function SettlementWorkspace({ stage }: { stage: Stage }) {
  const [params, setParams] = useSearchParams();
  const { title, list } = stages[stage];
  const pageParam = Number(params.get("page"));
  const page =
    Number.isSafeInteger(pageParam) && pageParam > 1 ? pageParam - 1 : 0;
  const status = params.get("status") ?? "";
  const product = params.get("product") ?? "";
  const company = params.get("company") ?? "";
  const code = params.get("code") ?? "";
  const results = useQuery({
    queryKey: [...publicationKey, "settlement-list", page],
    queryFn: ({ signal }) =>
      listPublications(
        { status: "COMPLETE", page, size: pageSize, includeSettlement: true },
        signal,
      ),
    refetchInterval: ({ state }) =>
      !state.error && stage === "subscription" ? 30000 : false,
  });
  const items = (results.data?.items ?? []).filter(
    (item) =>
      matches(item.title, product) &&
      matches(item.companyName, company) &&
      matches(item.offeringId, code) &&
      (!status || status === stageStatus(stage, item.settlement)),
  );
  const id = params.get("id") || items[0]?.offeringId;

  function update(name: string, value: string) {
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value) next.set(name, value);
        else next.delete(name);
        if (name !== "id") next.delete("id");
        return next;
      },
      { replace: name !== "id", state: { preserveScroll: true } },
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={title}
        breadcrumbs={[{ label: "발행·공모" }, { label: title }]}
      />
      {stageStatuses[stage].length > 0 && (
        <WorkspaceStatusTabs
          labels={Object.fromEntries(
            stageStatuses[stage].map((state) => [state, label(state)]),
          )}
          value={status}
          onChange={(value) => update("status", value)}
        />
      )}
      <section
        aria-label="현재 페이지에서 검색"
        className="grid gap-3 rounded-2xl border border-line bg-white p-4 sm:grid-cols-3"
      >
        {(
          [
            ["code", "상품번호", code],
            ["product", "상품명", product],
            ["company", "기업명", company],
          ] as const
        ).map(([name, caption, value]) => (
          <label key={name} className="space-y-1 text-small font-bold">
            <span>{caption}</span>
            <input
              className={inputClass}
              value={value}
              placeholder={`${caption} 입력`}
              onChange={(event) => update(name, event.target.value)}
            />
          </label>
        ))}
      </section>
      <section className={panelClass}>
        <h2 className="text-title font-bold">{list}</h2>
        {results.isPending && <p role="status">목록을 불러오는 중입니다.</p>}
        {results.error && <p role="alert">{results.error.message}</p>}
        {results.data && !results.error && (
          <>
            <WorkspaceTable
              className="min-w-[1040px]"
              columns={columns[stage]}
              selectedId={id}
              rows={items.flatMap((item) =>
                item.offeringId
                  ? [{ id: item.offeringId, cells: cells(stage, item) }]
                  : [],
              )}
              onSelect={(selected) => update("id", selected)}
            />
            <div className="flex items-center gap-3">
              <button
                type="button"
                disabled={page === 0}
                onClick={() => update("page", String(page))}
              >
                이전
              </button>
              <span>{page + 1} 페이지</span>
              <button
                type="button"
                disabled={
                  (page + 1) * pageSize >= (results.data.totalCount ?? 0)
                }
                onClick={() => update("page", String(page + 2))}
              >
                다음
              </button>
            </div>
          </>
        )}
      </section>
      <div id="detail" className="scroll-mt-20">
        {id && (
          <SelectedOffering key={`${stage}:${id}`} id={id} stage={stage} />
        )}
      </div>
    </div>
  );
}

export function SettlementRecord({ stage }: { stage: Stage }) {
  const { id = "" } = useParams();
  const { title } = stages[stage];
  return (
    <div className="space-y-5">
      <PageHeader
        title={title}
        breadcrumbs={[{ label: title, href: stages[stage].path }]}
      />
      {id && <SelectedOffering key={id} id={id} stage={stage} />}
    </div>
  );
}
