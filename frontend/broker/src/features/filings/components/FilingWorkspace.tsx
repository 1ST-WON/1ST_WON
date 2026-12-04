import { asyncView } from "@/shared/ui/asyncView";
import { read } from "@/shared/api/portal";
import { PageHeader } from "@/shared/ui/PageHeader";
import { parseFilingQuery } from "../query";

import { FilingDetail } from "./FilingDetail";
import { FilingFilters } from "./FilingFilters";
import { FilingStageTabs } from "./FilingStageTabs";
import { FilingTable } from "./FilingTable";

type RawSearchParams = Record<string, string | string[] | undefined>;

export const FilingWorkspace = asyncView(async function FilingWorkspace({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const { query, selectedNo } = parseFilingQuery(await searchParams);
  // 효력 종료(공모 마감) 여부는 요청 시각에 따라 달라지므로 프리렌더하지 않는다.

  const now = new Date().toISOString();
  const { items, totalCount } = await read<
    typeof import("../store").searchFilings
  >("features/filings/store/searchFilings", query, now);
  const counts = await read<typeof import("../store").countByStage>(
    "features/filings/store/countByStage",
    query,
    now,
  );

  // 선택한 상품이 없거나 현재 목록에 없으면 목록의 첫 건을 보여 준다.
  // 다른 필터 때문에 목록 밖이어도 직접 연 주소(?id=)는 열어 준다.
  const detail =
    (selectedNo
      ? await read<typeof import("../store").getFilingRow>(
          "features/filings/store/getFilingRow",
          selectedNo,
          now,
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
          { label: "증권신고 관리" },
        ]}
        title="증권신고 관리"
      />
      <FilingStageTabs counts={counts} query={query} />
      <FilingFilters query={query} />
      <FilingTable
        items={items}
        totalCount={totalCount}
        query={query}
        selectedNo={detail?.productNo}
      />
      <div id="detail" aria-hidden className="-mt-5 h-0 scroll-mt-20" />
      {detail ? (
        <FilingDetail row={detail} />
      ) : (
        <section className="flex min-h-[200px] items-center justify-center rounded-2xl border border-line bg-white text-body text-muted shadow-card">
          목록에서 상품을 선택하면 증권신고 상세가 표시됩니다.
        </section>
      )}
    </>
  );
});

export function FilingWorkspaceSkeleton() {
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
