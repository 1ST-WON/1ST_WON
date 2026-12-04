import { asyncView } from "@/shared/ui/asyncView";
import { read } from "@/shared/api/portal";
import { PageHeader } from "@/shared/ui/PageHeader";
import { parseReviewQuery } from "../query";

import { ReviewDetail } from "./ReviewDetail";
import { ReviewFilters } from "./ReviewFilters";
import { ReviewHeaderActions } from "./ReviewHeaderActions";
import { ReviewListPanel } from "./ReviewListPanel";
import { ReviewStageTabs } from "./ReviewStageTabs";

type RawSearchParams = Record<string, string | string[] | undefined>;

export const ReviewWorkspace = asyncView(async function ReviewWorkspace({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const { query, selectedId, tab } = parseReviewQuery(await searchParams);
  const { items, totalCount } = await read<
    typeof import("../store").searchApplications
  >("features/applications/store/searchApplications", query);
  const counts = await read<typeof import("../store").countByStage>(
    "features/applications/store/countByStage",
    query,
  );

  // 선택한 신청이 없거나 현재 목록(페이지)에 없으면 목록의 첫 건을 보여 준다.
  // 다른 필터 때문에 목록 밖이어도 직접 연 주소(?id=)는 열어 준다.
  const detail =
    (selectedId
      ? await read<typeof import("../store").getApplication>(
          "features/applications/store/getApplication",
          selectedId,
        )
      : undefined) ?? items[0];

  return (
    <>
      <PageHeader
        breadcrumbs={[
          { label: "홈", href: "/" },
          { label: "업무관리" },
          { label: "사업 심사 관리" },
        ]}
        title="사업 심사 관리"
        actions={
          <ReviewHeaderActions
            key={detail?.id}
            applicationId={detail?.id}
            canReceive={detail?.status === "RECEIVED"}
            receiveDisabledReason="심사 접수 상태의 신청만 접수 처리할 수 있습니다."
          />
        }
      />

      <ReviewStageTabs counts={counts} query={query} />
      <ReviewFilters query={query} />

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(420px,0.9fr)_minmax(0,1.7fr)]">
        <ReviewListPanel
          items={items}
          totalCount={totalCount}
          query={query}
          selectedId={detail?.id}
        />
        {detail ? (
          <ReviewDetail application={detail} initialTab={tab} />
        ) : (
          <section className="flex min-h-[320px] items-center justify-center rounded-2xl border border-line bg-white text-body text-muted shadow-card">
            목록에서 신청 건을 선택하면 상세 내용이 표시됩니다.
          </section>
        )}
      </div>
    </>
  );
});

export function ReviewWorkspaceSkeleton() {
  return (
    <>
      <div className="h-[100px] animate-pulse rounded-2xl bg-white/60" />
      <div className="h-[56px] animate-pulse rounded-2xl bg-white/60" />
      <div className="h-[76px] animate-pulse rounded-2xl border border-line bg-white shadow-card" />
      <div className="h-[600px] animate-pulse rounded-2xl border border-line bg-white shadow-card" />
    </>
  );
}
