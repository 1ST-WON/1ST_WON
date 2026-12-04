import { asyncView } from "@/shared/ui/asyncView";
import { read } from "@/shared/api/portal";
import { PageHeader } from "@/shared/ui/PageHeader";
import { parsePublishQuery } from "../query";

import { PublishDetail } from "./PublishDetail";
import { PublishFilters } from "./PublishFilters";
import { PublishStageTabs } from "./PublishStageTabs";
import { PublishTable } from "./PublishTable";

type RawSearchParams = Record<string, string | string[] | undefined>;

export const PublishWorkspace = asyncView(async function PublishWorkspace({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const { query, selectedNo } = parsePublishQuery(await searchParams);
  // 공개 단계(예약·진행·종료)는 요청 시각에 따라 달라지므로 프리렌더하지 않는다.

  const now = new Date().toISOString();
  const { items, totalCount } = await read<
    typeof import("../store").searchPublish
  >("features/offering-publish/store/searchPublish", query, now);
  const counts = await read<typeof import("../store").countByStage>(
    "features/offering-publish/store/countByStage",
    query,
    now,
  );

  // 선택한 상품이 없거나 현재 목록에 없으면 목록의 첫 건을 보여 준다.
  // 다른 필터 때문에 목록 밖이어도 직접 연 주소(?id=)는 열어 준다.
  const detail =
    (selectedNo
      ? await read<typeof import("../store").getPublishRow>(
          "features/offering-publish/store/getPublishRow",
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
          { label: "상품관리" },
          { label: "공모상품 공개 관리" },
        ]}
        title="공모상품 공개 관리"
      />
      <PublishStageTabs counts={counts} query={query} />
      <PublishFilters query={query} />
      <PublishTable
        items={items}
        totalCount={totalCount}
        query={query}
        selectedNo={detail?.productNo}
      />
      <div id="detail" aria-hidden className="-mt-5 h-0 scroll-mt-20" />
      {detail ? (
        <PublishDetail row={detail} />
      ) : (
        <section className="flex min-h-[200px] items-center justify-center rounded-2xl border border-line bg-white text-body text-muted shadow-card">
          목록에서 상품을 선택하면 공개 정보가 표시됩니다.
        </section>
      )}
    </>
  );
});

export function PublishWorkspaceSkeleton() {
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
