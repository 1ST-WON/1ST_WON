import { asyncView } from "@/shared/ui/asyncView";
import { read } from "@/shared/api/portal";
import { PageHeader } from "@/shared/ui/PageHeader";
import { parsePayQuery } from "../query";

import { PayDetail } from "./PayDetail";
import { PayFilters } from "./PayFilters";
import { PayTable } from "./PayTable";

type RawSearchParams = Record<string, string | string[] | undefined>;

export const PayWorkspace = asyncView(async function PayWorkspace({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const { query, selectedNo } = parsePayQuery(await searchParams);
  const { items, totalCount } = await read<
    typeof import("../store").searchPayouts
  >("features/payout/store/searchPayouts", query);

  // 선택한 상품이 없거나 현재 목록에 없으면 목록의 첫 건을 보여 준다.
  // 다른 필터 때문에 목록 밖이어도 직접 연 주소(?id=)는 열어 준다.
  const detail =
    (selectedNo
      ? await read<typeof import("../store").getPayoutRow>(
          "features/payout/store/getPayoutRow",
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
          { label: "청약·배정" },
          { label: "조달금 지급 관리" },
        ]}
        title="조달금 지급 관리"
      />
      <PayFilters query={query} />
      <PayTable
        items={items}
        totalCount={totalCount}
        query={query}
        selectedNo={detail?.payout.productNo}
      />
      <div id="detail" aria-hidden className="-mt-5 h-0 scroll-mt-20" />
      {detail ? (
        <PayDetail row={detail} />
      ) : (
        <section className="flex min-h-[200px] items-center justify-center rounded-2xl border border-line bg-white text-body text-muted shadow-card">
          목록에서 상품을 선택하면 조달금 지급 상세가 표시됩니다.
        </section>
      )}
    </>
  );
});

export function PayWorkspaceSkeleton() {
  return (
    <>
      <div className="h-[100px] animate-pulse rounded-2xl bg-white/60" />
      <div className="h-[76px] animate-pulse rounded-2xl border border-line bg-white shadow-card" />
      <div className="h-[260px] animate-pulse rounded-2xl border border-line bg-white shadow-card" />
      <div className="h-[420px] animate-pulse rounded-2xl border border-line bg-white shadow-card" />
    </>
  );
}
