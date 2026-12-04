import { asyncView } from "@/shared/ui/asyncView";
import { read } from "@/shared/api/portal";
import { PageHeader } from "@/shared/ui/PageHeader";
import { parseIssueQuery } from "../query";

import { IssueDetail } from "./IssueDetail";
import { IssueFilters } from "./IssueFilters";
import { IssueStageTabs } from "./IssueStageTabs";
import { IssueTable } from "./IssueTable";

type RawSearchParams = Record<string, string | string[] | undefined>;

export const IssueWorkspace = asyncView(async function IssueWorkspace({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const { query, selectedNo } = parseIssueQuery(await searchParams);
  const { items, totalCount } = await read<
    typeof import("../store").searchIssuances
  >("features/token-issuance/store/searchIssuances", query);
  const counts = await read<typeof import("../store").countIssuancesByStatus>(
    "features/token-issuance/store/countIssuancesByStatus",
    query,
  );

  // 선택한 상품이 없거나 현재 목록에 없으면 목록의 첫 건을 보여 준다.
  // 다른 필터 때문에 목록 밖이어도 직접 연 주소(?id=)는 열어 준다.
  const detail =
    (selectedNo
      ? await read<typeof import("../store").getIssueRow>(
          "features/token-issuance/store/getIssueRow",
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
          { label: "발행·공시" },
          { label: "토큰 발행 관리" },
        ]}
        title="토큰 발행 관리"
      />
      <IssueStageTabs counts={counts} query={query} />
      <IssueFilters query={query} />
      <IssueTable
        items={items}
        totalCount={totalCount}
        query={query}
        selectedNo={detail?.issuance.productNo}
      />
      <div id="detail" aria-hidden className="-mt-5 h-0 scroll-mt-20" />
      {detail ? (
        <IssueDetail row={detail} />
      ) : (
        <section className="flex min-h-[200px] items-center justify-center rounded-2xl border border-line bg-white text-body text-muted shadow-card">
          목록에서 상품을 선택하면 발행 상세가 표시됩니다.
        </section>
      )}
    </>
  );
});

export function IssueWorkspaceSkeleton() {
  return (
    <>
      <div className="h-[100px] animate-pulse rounded-2xl bg-white/60" />
      <div className="h-[56px] animate-pulse rounded-2xl bg-white/60" />
      <div className="h-[76px] animate-pulse rounded-2xl border border-line bg-white shadow-card" />
      <div className="h-[300px] animate-pulse rounded-2xl border border-line bg-white shadow-card" />
      <div className="h-[420px] animate-pulse rounded-2xl border border-line bg-white shadow-card" />
    </>
  );
}
