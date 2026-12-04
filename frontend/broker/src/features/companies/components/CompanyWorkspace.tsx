import { asyncView } from "@/shared/ui/asyncView";
import { read } from "@/shared/api/portal";
import { PageHeader } from "@/shared/ui/PageHeader";

import { parseCompanyQuery } from "../query";
import { CompanyDetailPanel } from "./CompanyDetailPanel";
import { CompanyFilters } from "./CompanyFilters";
import { CompanyListPanel } from "./CompanyListPanel";
import { CompanyStatusTabs } from "./CompanyStatusTabs";

type RawSearchParams = Record<string, string | string[] | undefined>;

export const CompanyWorkspace = asyncView(async function CompanyWorkspace({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const { query, selectedId } = parseCompanyQuery(await searchParams);
  const { items, totalCount } = await read<
    typeof import("../store").listCompanies
  >("features/companies/store/listCompanies", query);
  const counts = await read<typeof import("../store").countCompaniesByStatus>(
    "features/companies/store/countCompaniesByStatus",
    query,
  );

  // 선택한 신청이 없거나 현재 목록에 없으면 목록의 첫 건을 보여 준다.
  const selected =
    (selectedId ? items.find((item) => item.id === selectedId) : undefined) ??
    items[0];
  // 선택 건이 목록 밖(다른 필터)이어도 직접 연 주소는 열어 준다.
  const detail =
    selected ??
    (selectedId
      ? await read<typeof import("../store").getCompany>(
          "features/companies/store/getCompany",
          selectedId,
        )
      : undefined);

  return (
    <>
      <PageHeader
        breadcrumbs={[
          { label: "홈", href: "/" },
          { label: "업무관리" },
          { label: "기업 등록 승인" },
        ]}
        title="기업 등록 승인"
      />

      <CompanyStatusTabs counts={counts} query={query} />
      <CompanyFilters query={query} />

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(380px,0.85fr)_minmax(0,2fr)]">
        <CompanyListPanel
          items={items}
          totalCount={totalCount}
          query={query}
          selectedId={detail?.id}
        />
        {detail ? (
          <CompanyDetailPanel key={detail.id} company={detail} />
        ) : (
          <section className="flex min-h-[320px] items-center justify-center rounded-2xl border border-line bg-white text-body text-muted shadow-card">
            목록에서 신청 건을 선택하면 상세 내용이 표시됩니다.
          </section>
        )}
      </div>
    </>
  );
});

export function CompanyWorkspaceSkeleton() {
  return (
    <>
      <div className="h-[100px] animate-pulse rounded-2xl bg-white/60" />
      <div className="h-[56px] animate-pulse rounded-2xl bg-white/60" />
      <div className="h-[76px] animate-pulse rounded-2xl border border-line bg-white shadow-card" />
      <div className="h-[640px] animate-pulse rounded-2xl border border-line bg-white shadow-card" />
    </>
  );
}
