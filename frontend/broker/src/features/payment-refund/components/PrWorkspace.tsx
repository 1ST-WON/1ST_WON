import { asyncView } from "@/shared/ui/asyncView";
import { read } from "@/shared/api/portal";
import { PageHeader } from "@/shared/ui/PageHeader";
import { parsePrQuery } from "../query";

import { PrDetail } from "./PrDetail";
import { PrFilters } from "./PrFilters";
import { PrTable } from "./PrTable";

type RawSearchParams = Record<string, string | string[] | undefined>;

export const PrWorkspace = asyncView(async function PrWorkspace({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const { query, selectedNo } = parsePrQuery(await searchParams);
  // 청약 마감 여부는 요청 시각에 따라 달라지므로 프리렌더하지 않는다.

  const now = new Date().toISOString();
  const { items, totalCount } = await read<
    typeof import("../store").searchPayments
  >("features/payment-refund/store/searchPayments", query, now);

  // 선택한 상품이 없거나 현재 목록에 없으면 목록의 첫 건을 보여 준다.
  // 다른 필터 때문에 목록 밖이어도 직접 연 주소(?id=)는 열어 준다.
  const detail =
    (selectedNo
      ? await read<typeof import("../store").getPaymentRow>(
          "features/payment-refund/store/getPaymentRow",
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
          { label: "납입·환불 관리" },
        ]}
        title="납입·환불 관리"
      />
      <PrFilters query={query} />
      <PrTable
        items={items}
        totalCount={totalCount}
        query={query}
        selectedNo={detail?.productNo}
      />
      <div id="detail" aria-hidden className="-mt-5 h-0 scroll-mt-20" />
      {detail ? (
        <PrDetail row={detail} />
      ) : (
        <section className="flex min-h-[200px] items-center justify-center rounded-2xl border border-line bg-white text-body text-muted shadow-card">
          목록에서 상품을 선택하면 납입·환불 상세가 표시됩니다.
        </section>
      )}
    </>
  );
});

export function PrWorkspaceSkeleton() {
  return (
    <>
      <div className="h-[100px] animate-pulse rounded-2xl bg-white/60" />
      <div className="h-[76px] animate-pulse rounded-2xl border border-line bg-white shadow-card" />
      <div className="h-[260px] animate-pulse rounded-2xl border border-line bg-white shadow-card" />
      <div className="h-[420px] animate-pulse rounded-2xl border border-line bg-white shadow-card" />
    </>
  );
}
