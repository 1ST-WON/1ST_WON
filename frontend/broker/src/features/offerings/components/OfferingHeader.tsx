import { asyncView } from "@/shared/ui/asyncView";
import { read } from "@/shared/api/portal";
import Link from "@/shared/ui/Link";
import { ChevronLeftIcon } from "@/shared/ui/icons";
import { PageHeader } from "@/shared/ui/PageHeader";
import { latestRequest } from "@/features/issuance/store";
import {
  ISSUANCE_STATUS_LABELS,
  REGISTRATION_STATUS_LABELS,
} from "@/features/issuance/types";
import type { Offering } from "../store";
import {
  FILING_STATUS_LABELS,
  PUBLICATION_PHASE_LABELS,
  type PublicationPhase,
} from "../types";

export type OfferingTab =
  "filing" | "prospectus" | "publication" | "issuance" | "registration";

const TABS: Array<{ key: OfferingTab; label: string; path: string }> = [
  { key: "filing", label: "증권신고서", path: "" },
  { key: "prospectus", label: "투자설명서", path: "/prospectus" },
  { key: "publication", label: "상품 공개", path: "/publication" },
  { key: "issuance", label: "발행 요청", path: "/issuance" },
  { key: "registration", label: "전자등록", path: "/registration" },
];

interface OfferingHeaderProps {
  offering: Offering;
  current: OfferingTab;
  phase: PublicationPhase;
  prospectusCurrent: boolean;
}

export const OfferingHeader = asyncView(async function OfferingHeader({
  offering,
  current,
  phase,
  prospectusCurrent,
}: OfferingHeaderProps) {
  const { application } = offering.product;
  const { filing, prospectus } = offering.record;
  const issuance = await read<
    typeof import("@/features/issuance/store").getIssuance
  >("features/issuance/store/getIssuance", application.id);
  const issuanceRequest = issuance && latestRequest(issuance.record);
  const registration = issuance?.record.registration;
  const badges: Record<OfferingTab, { text: string; done: boolean }> = {
    filing: {
      text: FILING_STATUS_LABELS[filing.status],
      done: filing.status === "EFFECTIVE",
    },
    prospectus: {
      text: !prospectus
        ? "미등록"
        : prospectusCurrent
          ? "등록 완료"
          : "재등록 필요",
      done: prospectusCurrent,
    },
    publication: {
      text: PUBLICATION_PHASE_LABELS[phase],
      done: phase !== "NOT_SCHEDULED",
    },
    issuance: {
      text: issuanceRequest
        ? ISSUANCE_STATUS_LABELS[issuanceRequest.status]
        : "대기",
      done: issuanceRequest?.status === "COMPLETED",
    },
    registration: {
      text: registration
        ? REGISTRATION_STATUS_LABELS[registration.status]
        : "대기",
      done: registration?.status === "REFLECTED",
    },
  };
  const currentTab = TABS.find((tab) => tab.key === current);

  return (
    <>
      <PageHeader
        breadcrumbs={[
          { label: "홈", href: "/" },
          { label: "발행·공시" },
          { label: "발행·공시 현황", href: "/offerings" },
          { label: application.company.name },
          ...(currentTab ? [{ label: currentTab.label }] : []),
        ]}
        title={application.project.title}
        description={`${application.company.name} · 신청 ${application.id}`}
        actions={
          <>
            <Link
              href={`/products/${application.id}`}
              className="flex h-10 items-center rounded-xl border border-line bg-white px-4 text-small font-bold text-foreground/80 transition hover:border-accent hover:text-accent"
            >
              상품 설정
            </Link>
            <Link
              href="/offerings"
              className="flex h-10 items-center gap-1 rounded-xl border border-line bg-white px-4 text-small font-bold text-foreground/80 transition hover:border-accent hover:text-accent"
            >
              <ChevronLeftIcon className="h-4 w-4" />
              목록으로
            </Link>
          </>
        }
      />

      <nav aria-label="발행·공시 단계" className="-mt-1 overflow-x-auto">
        <ul className="flex min-w-max gap-1 rounded-2xl border border-line bg-white p-1.5 shadow-card">
          {TABS.map((tab) => {
            const active = tab.key === current;
            const badge = badges[tab.key];
            return (
              <li key={tab.key} className="flex-1">
                <Link
                  href={`/offerings/${application.id}${tab.path}`}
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
});

export function OfferingViewSkeleton() {
  return (
    <>
      <div className="h-[76px] animate-pulse rounded-2xl bg-white/60" />
      <div className="h-14 animate-pulse rounded-2xl bg-white/60" />
      <div className="grid gap-5 xl:grid-cols-[1fr_360px]">
        <div className="h-[520px] animate-pulse rounded-2xl border border-line bg-white shadow-card" />
        <div className="h-[420px] animate-pulse rounded-2xl border border-line bg-white shadow-card" />
      </div>
    </>
  );
}
