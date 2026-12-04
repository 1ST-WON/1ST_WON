import { asyncView } from "@/shared/ui/asyncView";
import { read } from "@/shared/api/portal";
import { PageHeader } from "@/shared/ui/PageHeader";
import { parseStatusQuery } from "../query";

import { StatusDetail } from "./StatusDetail";
import { StatusFilters } from "./StatusFilters";
import { StatusStageTabs } from "./StatusStageTabs";
import { StatusTable } from "./StatusTable";

type RawSearchParams = Record<string, string | string[] | undefined>;

export const StatusWorkspace = asyncView(async function StatusWorkspace({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const { query, selectedNo } = parseStatusQuery(await searchParams);
  // 청약 상태(예정·진행·마감)는 요청 시각에 따라 달라지므로 프리렌더하지 않는다.

  const now = new Date().toISOString();
  const { items, totalCount } = await read<
    typeof import("../store").searchStatus
  >("features/subscription-status/store/searchStatus", query, now);
  const counts = await read<typeof import("../store").countByStage>(
    "features/subscription-status/store/countByStage",
    query,
    now,
  );

  // 선택한 상품이 없거나 현재 목록에 없으면 목록의 첫 건을 보여 준다.
  // 다른 필터 때문에 목록 밖이어도 직접 연 주소(?id=)는 열어 준다.
  const detail =
    (selectedNo
      ? await read<typeof import("../store").getStatusRow>(
          "features/subscription-status/store/getStatusRow",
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
          { label: "청약·배정" },
          { label: "청약 현황 및 마감 관리" },
        ]}
        title="청약 현황 및 마감 관리"
      />
      <StatusStageTabs counts={counts} query={query} />
      <StatusFilters query={query} />
      <StatusTable
        items={items}
        totalCount={totalCount}
        query={query}
        selectedNo={detail?.productNo}
      />
      <div id="detail" aria-hidden className="-mt-5 h-0 scroll-mt-20" />
      {detail ? (
        <StatusDetail row={detail} />
      ) : (
        <section className="flex min-h-[200px] items-center justify-center rounded-2xl border border-line bg-white text-body text-muted shadow-card">
          목록에서 상품을 선택하면 청약 상세가 표시됩니다.
        </section>
      )}
    </>
  );
});

export function StatusWorkspaceSkeleton() {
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
