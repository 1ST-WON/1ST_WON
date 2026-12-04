import { read } from "@/shared/api/portal";
import Link from "@/shared/ui/Link";
import { notFound } from "@/shared/lib/navigation";
import { ChevronLeftIcon } from "@/shared/ui/icons";
import { PageHeader } from "@/shared/ui/PageHeader";
import { publicationPhase } from "@/features/offerings/store";
import {
  PUBLICATION_PHASE_LABELS,
  type PublicationPhase,
} from "@/features/offerings/types";
import { type Listing } from "../store";

export type SubscriptionTab = "status" | "allocation" | "refunds";

const TABS: Array<{ key: SubscriptionTab; label: string; path: string }> = [
  { key: "status", label: "청약 현황", path: "" },
  { key: "allocation", label: "배정", path: "/allocation" },
  { key: "refunds", label: "증거금 환불", path: "/refunds" },
];

/** 청약·배정 화면 공통: 상품을 찾고 현재 시각 기준 청약 단계를 계산한다. */
export async function loadListing(params: Promise<{ id: string }>) {
  const { id } = await params;
  // 청약 진행·마감 여부는 요청 시각에 따라 달라지므로 프리렌더하지 않는다.

  const listing = await read<typeof import("../store").getListing>(
    "features/subscriptions/store/getListing",
    id,
  );
  if (!listing) notFound();
  const now = new Date().toISOString();
  return {
    listing,
    now,
    phase: publicationPhase(listing.offering.record, now),
  };
}

function badgesOf(
  listing: Listing,
  phase: PublicationPhase,
): Record<SubscriptionTab, { text: string; done: boolean }> {
  const { closing, allocation } = listing.book;
  const pendingRefunds =
    allocation?.rows.filter((row) => row.refundStatus === "PENDING").length ??
    0;
  return {
    status: {
      text: closing ? "마감 완료" : PUBLICATION_PHASE_LABELS[phase],
      done: Boolean(closing),
    },
    allocation: {
      text: allocation?.confirmedAt
        ? "확정"
        : allocation
          ? "확정 전"
          : "미실행",
      done: Boolean(allocation?.confirmedAt),
    },
    refunds: {
      text: !allocation?.confirmedAt
        ? "대기"
        : pendingRefunds > 0
          ? `${pendingRefunds}건 대기`
          : "완료",
      done: Boolean(allocation?.confirmedAt) && pendingRefunds === 0,
    },
  };
}

export function SubscriptionHeader({
  listing,
  phase,
  current,
}: {
  listing: Listing;
  phase: PublicationPhase;
  current: SubscriptionTab;
}) {
  const { application } = listing.offering.product;
  const badges = badgesOf(listing, phase);
  const currentTab = TABS.find((tab) => tab.key === current);

  return (
    <>
      <PageHeader
        breadcrumbs={[
          { label: "홈", href: "/" },
          { label: "청약·배정" },
          { label: "청약·배정 현황", href: "/subscriptions" },
          { label: application.company.name },
          ...(currentTab ? [{ label: currentTab.label }] : []),
        ]}
        title={application.project.title}
        description={`${application.company.name} · 신청 ${application.id}`}
        actions={
          <>
            <Link
              href={`/offerings/${application.id}/publication`}
              className="flex h-10 items-center rounded-xl border border-line bg-white px-4 text-small font-bold text-foreground/80 transition hover:border-accent hover:text-accent"
            >
              공개 정보
            </Link>
            <Link
              href="/subscriptions"
              className="flex h-10 items-center gap-1 rounded-xl border border-line bg-white px-4 text-small font-bold text-foreground/80 transition hover:border-accent hover:text-accent"
            >
              <ChevronLeftIcon className="h-4 w-4" />
              목록으로
            </Link>
          </>
        }
      />
      <nav aria-label="청약·배정 단계" className="-mt-1 overflow-x-auto">
        <ul className="flex min-w-max gap-1 rounded-2xl border border-line bg-white p-1.5 shadow-card">
          {TABS.map((tab) => {
            const active = tab.key === current;
            const badge = badges[tab.key];
            return (
              <li key={tab.key} className="flex-1">
                <Link
                  href={`/subscriptions/${application.id}${tab.path}`}
                  aria-current={active ? "page" : undefined}
                  className={`flex h-11 items-center justify-center gap-2 rounded-xl px-5 text-body font-bold transition ${
                    active
                      ? "bg-accent text-white"
                      : "text-foreground/70 hover:bg-[#f1f5fb] hover:text-accent"
                  }`}
                >
                  {tab.label}
                  <span
                    className={`rounded-full px-2 py-0.5 text-caption font-bold ${
                      active
                        ? "bg-white/20 text-white"
                        : badge.done
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-[#eef1f5] text-foreground/60"
                    }`}
                  >
                    {badge.text}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}

export function SubscriptionViewSkeleton() {
  return (
    <>
      <div className="h-[76px] animate-pulse rounded-2xl bg-white/60" />
      <div className="h-14 animate-pulse rounded-2xl bg-white/60" />
      <div className="h-[140px] animate-pulse rounded-2xl border border-line bg-white shadow-card" />
      <div className="h-[460px] animate-pulse rounded-2xl border border-line bg-white shadow-card" />
    </>
  );
}
