import { asyncView } from "@/shared/ui/asyncView";
import { read } from "@/shared/api/portal";
import { PageHeader } from "@/shared/ui/PageHeader";
import { parseRequestQuery } from "../query";

import { RequestDetail } from "./RequestDetail";
import { RequestFilters } from "./RequestFilters";
import { RequestListPanel } from "./RequestListPanel";
import { RequestStatusTabs } from "./RequestStatusTabs";

type RawSearchParams = Record<string, string | string[] | undefined>;

export const RequestWorkspace = asyncView(async function RequestWorkspace({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const { query, selectedId } = parseRequestQuery(await searchParams);
  const { items, totalCount } = await read<
    typeof import("../store").searchRequests
  >("features/issuance-requests/store/searchRequests", query);
  const counts = await read<typeof import("../store").countRequestsByStatus>(
    "features/issuance-requests/store/countRequestsByStatus",
    query,
  );

  // 선택한 신청이 없거나 현재 목록에 없으면 목록의 첫 건을 보여 준다.
  // 다른 필터 때문에 목록 밖이어도 직접 연 주소(?id=)는 열어 준다.
  const detail =
    (selectedId
      ? await read<typeof import("../store").getRequestRow>(
          "features/issuance-requests/store/getRequestRow",
          selectedId,
        )
      : null) ??
    items[0] ??
    null;

  return (
    <>
      <PageHeader
        breadcrumbs={[
          { label: "홈", href: "/" },
          { label: "업무관리" },
          { label: "발행 신청 관리" },
        ]}
        title="발행 신청 관리"
      />

      <RequestStatusTabs counts={counts} query={query} />
      <RequestFilters query={query} />

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(420px,0.9fr)_minmax(0,1.7fr)]">
        <RequestListPanel
          items={items}
          totalCount={totalCount}
          query={query}
          selectedId={detail?.request.id}
        />
        {detail ? (
          <RequestDetail row={detail} />
        ) : (
          <section className="flex min-h-[320px] items-center justify-center rounded-2xl border border-line bg-white text-body text-muted shadow-card">
            목록에서 신청 건을 선택하면 상세 내용이 표시됩니다.
          </section>
        )}
      </div>
    </>
  );
});

export function RequestWorkspaceSkeleton() {
  return (
    <>
      <div className="h-[100px] animate-pulse rounded-2xl bg-white/60" />
      <div className="h-[56px] animate-pulse rounded-2xl bg-white/60" />
      <div className="h-[76px] animate-pulse rounded-2xl border border-line bg-white shadow-card" />
      <div className="h-[600px] animate-pulse rounded-2xl border border-line bg-white shadow-card" />
    </>
  );
}
