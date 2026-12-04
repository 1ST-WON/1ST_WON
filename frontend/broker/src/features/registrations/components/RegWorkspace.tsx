import { asyncView } from "@/shared/ui/asyncView";
import { read } from "@/shared/api/portal";
import { formatUnits } from "@/shared/lib/money";
import { PageHeader } from "@/shared/ui/PageHeader";
import { parseRegQuery } from "../query";

import { RegDetail } from "./RegDetail";
import { RegFilters } from "./RegFilters";
import { RegHeaderActions } from "./RegHeaderActions";
import { RegStatusTabs } from "./RegStatusTabs";
import { RegTable } from "./RegTable";

type RawSearchParams = Record<string, string | string[] | undefined>;

export const RegWorkspace = asyncView(async function RegWorkspace({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const { query, selectedNo } = parseRegQuery(await searchParams);
  const { items, totalCount } = await read<
    typeof import("../store").searchRegistrations
  >("features/registrations/store/searchRegistrations", query);
  const counts = await read<
    typeof import("../store").countRegistrationsByStatus
  >("features/registrations/store/countRegistrationsByStatus", query);

  // 선택한 상품이 없거나 현재 목록에 없으면 목록의 첫 건을 보여 준다.
  // 다른 필터 때문에 목록 밖이어도 직접 연 주소(?id=)는 열어 준다.
  const detail =
    (selectedNo
      ? await read<typeof import("../store").getRegistrationRow>(
          "features/registrations/store/getRegistrationRow",
          selectedNo,
        )
      : null) ??
    items[0] ??
    null;

  const products = (
    await read<typeof import("../store").requestableProducts>(
      "features/registrations/store/requestableProducts",
    )
  ).map(({ productNo, offering, units }) => ({
    productNo,
    title: offering.product.application.project.title,
    company: offering.product.application.company.name,
    amountLabel: `${formatUnits(units)} 발행`,
  }));

  return (
    <>
      <PageHeader
        breadcrumbs={[
          { label: "홈", href: "/" },
          { label: "발행·공시" },
          { label: "전자등록 관리" },
        ]}
        title="전자등록 관리"
        actions={<RegHeaderActions products={products} />}
      />
      <RegStatusTabs counts={counts} query={query} />
      <RegFilters query={query} />
      <RegTable
        items={items}
        totalCount={totalCount}
        query={query}
        selectedNo={detail?.registration.productNo}
      />
      <div id="detail" aria-hidden className="-mt-5 h-0 scroll-mt-20" />
      {detail ? (
        <RegDetail row={detail} />
      ) : (
        <section className="flex min-h-[200px] items-center justify-center rounded-2xl border border-line bg-white text-body text-muted shadow-card">
          목록에서 상품을 선택하면 전자등록 상세가 표시됩니다.
        </section>
      )}
    </>
  );
});

export function RegWorkspaceSkeleton() {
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
