import { asyncView } from "@/shared/ui/asyncView";
import { read } from "@/shared/api/portal";
import { PageHeader } from "@/shared/ui/PageHeader";
import { parseAllocQuery } from "../query";

import { AllocDetail } from "./AllocDetail";
import { AllocFilters } from "./AllocFilters";
import { AllocTable } from "./AllocTable";

type RawSearchParams = Record<string, string | string[] | undefined>;

export const AllocWorkspace = asyncView(async function AllocWorkspace({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const { query, selectedNo } = parseAllocQuery(await searchParams);
  // 청약 마감 여부는 요청 시각에 따라 달라지므로 프리렌더하지 않는다.

  const now = new Date().toISOString();
  const { items, totalCount } = await read<
    typeof import("../store").searchAllocations
  >("features/allocation-mgmt/store/searchAllocations", query, now);

  // 선택한 상품이 없거나 현재 목록에 없으면 목록의 첫 건을 보여 준다.
  // 다른 필터 때문에 목록 밖이어도 직접 연 주소(?id=)는 열어 준다.
  const detail =
    (selectedNo
      ? await read<typeof import("../store").getAllocRow>(
          "features/allocation-mgmt/store/getAllocRow",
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
          { label: "배정 관리" },
        ]}
        title="배정 관리"
      />
      <AllocFilters query={query} />
      <AllocTable
        items={items}
        totalCount={totalCount}
        query={query}
        selectedNo={detail?.productNo}
      />
      <div id="detail" aria-hidden className="-mt-5 h-0 scroll-mt-20" />
      {detail ? (
        <AllocDetail row={detail} />
      ) : (
        <section className="flex min-h-[200px] items-center justify-center rounded-2xl border border-line bg-white text-body text-muted shadow-card">
          목록에서 상품을 선택하면 배정 관리 상세가 표시됩니다.
        </section>
      )}
    </>
  );
});

export function AllocWorkspaceSkeleton() {
  return (
    <>
      <div className="h-[100px] animate-pulse rounded-2xl bg-white/60" />
      <div className="h-[76px] animate-pulse rounded-2xl border border-line bg-white shadow-card" />
      <div className="h-[260px] animate-pulse rounded-2xl border border-line bg-white shadow-card" />
      <div className="h-[460px] animate-pulse rounded-2xl border border-line bg-white shadow-card" />
    </>
  );
}
