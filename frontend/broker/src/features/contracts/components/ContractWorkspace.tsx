import { asyncView } from "@/shared/ui/asyncView";
import { read } from "@/shared/api/portal";
import { approvedAmountOf, eokWonLabel } from "@/features/applications/metrics";

import { PageHeader } from "@/shared/ui/PageHeader";
import { parseContractQuery } from "../query";

import { ContractDetail } from "./ContractDetail";
import { ContractFilters } from "./ContractFilters";
import {
  ContractHeaderActions,
  type RegisterableRequest,
} from "./ContractHeaderActions";
import { ContractStatusTabs } from "./ContractStatusTabs";
import { ContractTable } from "./ContractTable";

type RawSearchParams = Record<string, string | string[] | undefined>;

export const ContractWorkspace = asyncView(async function ContractWorkspace({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const { query, selectedId } = parseContractQuery(await searchParams);
  const rows = await read<typeof import("../store").searchContracts>(
    "features/contracts/store/searchContracts",
    query,
  );
  const counts = await read<typeof import("../store").countContractsByStatus>(
    "features/contracts/store/countContractsByStatus",
    query,
  );

  // 선택한 계약이 없거나 현재 목록에 없으면 목록의 첫 건을 보여 준다.
  // 다른 필터 때문에 목록 밖이어도 직접 연 주소(?id=)는 열어 준다.
  const detail =
    (selectedId
      ? await read<typeof import("../store").getContractRow>(
          "features/contracts/store/getContractRow",
          selectedId,
        )
      : null) ??
    rows[0] ??
    null;

  const registerable = (
    await Promise.all(
      (
        await read<typeof import("../store").registerableRequests>(
          "features/contracts/store/registerableRequests",
        )
      ).map(async (request): Promise<RegisterableRequest[]> => {
        const application = await read<
          typeof import("@/features/applications/store").getApplication
        >("features/applications/store/getApplication", request.applicationId);
        return application
          ? [
              {
                id: request.id,
                title: application.project.title,
                company: application.company.name,
                amountLabel: eokWonLabel(approvedAmountOf(application)),
              },
            ]
          : [];
      }),
    )
  ).flat();

  return (
    <>
      <PageHeader
        breadcrumbs={[
          { label: "홈", href: "/" },
          { label: "업무관리" },
          { label: "투자계약 관리" },
        ]}
        title="투자계약 관리"
        actions={<ContractHeaderActions requests={registerable} />}
      />

      <ContractStatusTabs counts={counts} query={query} />
      <ContractFilters query={query} />
      <ContractTable
        rows={rows}
        query={query}
        selectedId={detail?.contract.id}
      />
      <div id="detail" aria-hidden className="-mt-5 h-0 scroll-mt-20" />
      {detail ? (
        <ContractDetail row={detail} />
      ) : (
        <section className="flex min-h-[200px] items-center justify-center rounded-2xl border border-line bg-white text-body text-muted shadow-card">
          목록에서 계약을 선택하면 상세 내용이 표시됩니다.
        </section>
      )}
    </>
  );
});

export function ContractWorkspaceSkeleton() {
  return (
    <>
      <div className="h-[100px] animate-pulse rounded-2xl bg-white/60" />
      <div className="h-[56px] animate-pulse rounded-2xl bg-white/60" />
      <div className="h-[76px] animate-pulse rounded-2xl border border-line bg-white shadow-card" />
      <div className="h-[260px] animate-pulse rounded-2xl border border-line bg-white shadow-card" />
      <div className="h-[420px] animate-pulse rounded-2xl border border-line bg-white shadow-card" />
    </>
  );
}
