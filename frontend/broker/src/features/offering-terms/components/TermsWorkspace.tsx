import { asyncView } from "@/shared/ui/asyncView";
import { read } from "@/shared/api/portal";
import { PageHeader } from "@/shared/ui/PageHeader";
import { parseTermsQuery } from "../query";

import { TermsDetail } from "./TermsDetail";
import { TermsFilters } from "./TermsFilters";
import { TermsStatusTabs } from "./TermsStatusTabs";
import { TermsTable } from "./TermsTable";

type RawSearchParams = Record<string, string | string[] | undefined>;

export const TermsWorkspace = asyncView(async function TermsWorkspace({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const { query, selectedNo } = parseTermsQuery(await searchParams);
  const { items, totalCount } = await read<
    typeof import("../store").searchConditions
  >("features/offering-terms/store/searchConditions", query);
  const counts = await read<typeof import("../store").countConditionsByStatus>(
    "features/offering-terms/store/countConditionsByStatus",
    query,
  );

  // 선택한 상품이 없거나 현재 목록에 없으면 목록의 첫 건을 보여 준다.
  // 다른 필터 때문에 목록 밖이어도 직접 연 주소(?id=)는 열어 준다.
  const detail =
    (selectedNo
      ? await read<typeof import("../store").getConditionRow>(
          "features/offering-terms/store/getConditionRow",
          selectedNo,
        )
      : null) ??
    items[0] ??
    null;

  return (
    <>
      <PageHeader
        breadcrumbs={[
          { label: "홈", href: "/" },
          { label: "상품관리" },
          { label: "발행·공모 조건 관리" },
        ]}
        title="발행·공모 조건 관리"
      />
      <TermsStatusTabs counts={counts} query={query} />
      <TermsFilters query={query} />
      <TermsTable
        items={items}
        totalCount={totalCount}
        query={query}
        selectedNo={detail?.condition.productNo}
      />
      <div id="detail" aria-hidden className="-mt-5 h-0 scroll-mt-20" />
      {detail ? (
        <TermsDetail row={detail} />
      ) : (
        <section className="flex min-h-[200px] items-center justify-center rounded-2xl border border-line bg-white text-body text-muted shadow-card">
          목록에서 상품을 선택하면 조건 상세가 표시됩니다.
        </section>
      )}
    </>
  );
});

export function TermsWorkspaceSkeleton() {
  return (
    <>
      <div className="h-[100px] animate-pulse rounded-2xl bg-white/60" />
      <div className="h-[56px] animate-pulse rounded-2xl bg-white/60" />
      <div className="h-[76px] animate-pulse rounded-2xl border border-line bg-white shadow-card" />
      <div className="h-[340px] animate-pulse rounded-2xl border border-line bg-white shadow-card" />
      <div className="h-[520px] animate-pulse rounded-2xl border border-line bg-white shadow-card" />
    </>
  );
}
