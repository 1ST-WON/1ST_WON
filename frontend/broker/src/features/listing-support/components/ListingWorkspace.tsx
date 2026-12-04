import { asyncView } from "@/shared/ui/asyncView";
import { read } from "@/shared/api/portal";
import { PageHeader } from "@/shared/ui/PageHeader";
import { parseListingQuery } from "../query";

import { ListingDetail } from "./ListingDetail";
import { ListingFilters } from "./ListingFilters";
import { ListingTable } from "./ListingTable";

type RawSearchParams = Record<string, string | string[] | undefined>;

export const ListingWorkspace = asyncView(async function ListingWorkspace({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const { query, selectedCode } = parseListingQuery(await searchParams);
  const { items, totalCount } = await read<
    typeof import("../store").searchListings
  >("features/listing-support/store/searchListings", query);

  // 선택한 종목이 없거나 현재 목록에 없으면 목록의 첫 건을 보여 준다.
  // 다른 필터 때문에 목록 밖이어도 직접 연 주소(?id=)는 열어 준다.
  const detail =
    (selectedCode
      ? await read<typeof import("../store").getListingRow>(
          "features/listing-support/store/getListingRow",
          selectedCode,
        )
      : null) ??
    items[0] ??
    null;

  return (
    <>
      <PageHeader
        breadcrumbs={[
          { label: "홈", href: "/" },
          { label: "거래·정산" },
          { label: "거래지원 및 종목 관리" },
        ]}
        title="거래지원 및 종목 관리"
      />
      <ListingFilters query={query} />
      <ListingTable
        items={items}
        totalCount={totalCount}
        query={query}
        selectedCode={detail?.listing.code}
      />
      <div id="detail" aria-hidden className="-mt-5 h-0 scroll-mt-20" />
      {detail ? (
        <ListingDetail row={detail} />
      ) : (
        <section className="flex min-h-[200px] items-center justify-center rounded-2xl border border-line bg-white text-body text-muted shadow-card">
          목록에서 종목을 선택하면 종목 상세가 표시됩니다.
        </section>
      )}
    </>
  );
});

export function ListingWorkspaceSkeleton() {
  return (
    <>
      <div className="h-[100px] animate-pulse rounded-2xl bg-white/60" />
      <div className="h-[76px] animate-pulse rounded-2xl border border-line bg-white shadow-card" />
      <div className="h-[260px] animate-pulse rounded-2xl border border-line bg-white shadow-card" />
      <div className="h-[420px] animate-pulse rounded-2xl border border-line bg-white shadow-card" />
    </>
  );
}
