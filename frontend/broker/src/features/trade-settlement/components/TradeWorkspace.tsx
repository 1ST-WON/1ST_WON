import { asyncView } from "@/shared/ui/asyncView";
import { read } from "@/shared/api/portal";
import Link from "@/shared/ui/Link";
import { PageHeader } from "@/shared/ui/PageHeader";

import { parseTradeQuery, type Variant } from "../tabs";
import { PaymentDetail } from "./PaymentDetail";
import { ReconWorkspace } from "./ReconPanel";
import { TradeFilters } from "./TradeFilters";
import { TradeTable } from "./TradeTable";
import { TradeTabs } from "./TradeTabs";
import { TransferDetail } from "./TransferDetail";

type RawSearchParams = Record<string, string | string[] | undefined>;

const TITLES: Record<Variant, string> = {
  payment: "거래대금·수수료 결제 관리",
  transfer: "권리이전 및 거래 대사",
};

/** 체결 정산 두 화면(결제 / 권리이전·대사)의 공통 구성. 같은 체결 단위 기록을 서로 다른 관점으로 보여 준다. */
export const TradeWorkspace = asyncView(async function TradeWorkspace({
  variant,
  searchParams,
}: {
  variant: Variant;
  searchParams: Promise<RawSearchParams>;
}) {
  const raw = await searchParams;
  const { query, selectedId } = parseTradeQuery(variant, raw);
  const reconView = variant === "transfer" && raw.view === "recon";
  const { items, totalCount } = await read<
    typeof import("../store").searchTrades
  >("features/trade-settlement/store/searchTrades", variant, query);
  const counts = await read<typeof import("../store").countTradesByTab>(
    "features/trade-settlement/store/countTradesByTab",
    variant,
    query,
  );

  // 선택한 체결이 없거나 현재 목록에 없으면 목록의 첫 건을 보여 준다.
  // 다른 필터 때문에 목록 밖이어도 직접 연 주소(?id=)는 열어 준다.
  const detail =
    (selectedId
      ? await read<typeof import("../store").getTradeRow>(
          "features/trade-settlement/store/getTradeRow",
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
          { label: "거래·정산" },
          { label: TITLES[variant] },
        ]}
        title={TITLES[variant]}
      />
      {variant === "transfer" && <TransferTabs recon={reconView} />}
      {reconView ? (
        <ReconWorkspace raw={raw} />
      ) : (
        <>
          <TradeTabs variant={variant} counts={counts} query={query} />
          <TradeFilters variant={variant} query={query} />
          <TradeTable
            variant={variant}
            items={items}
            totalCount={totalCount}
            query={query}
            selectedId={detail?.trade.id}
          />
          <div id="detail" aria-hidden className="-mt-5 h-0 scroll-mt-20" />
          {detail ? (
            variant === "payment" ? (
              <PaymentDetail row={detail} />
            ) : (
              <TransferDetail row={detail} />
            )
          ) : (
            <section className="flex min-h-[200px] items-center justify-center rounded-2xl border border-line bg-white text-body text-muted shadow-card">
              목록에서 체결을 선택하면 상세가 표시됩니다.
            </section>
          )}
        </>
      )}
    </>
  );
});

/** 권리이전 및 거래 대사 화면의 업무 전환 탭 */
function TransferTabs({ recon }: { recon: boolean }) {
  const tabs = [
    { label: "권리이전 관리", href: "/rights-transfers", selected: !recon },
    {
      label: "거래대사 관리",
      href: "/rights-transfers?view=recon",
      selected: recon,
    },
  ];
  return (
    <nav aria-label="업무 구분" className="flex gap-2">
      {tabs.map((tab) => (
        <Link
          key={tab.label}
          href={tab.href}
          aria-current={tab.selected ? "page" : undefined}
          className={`flex h-11 items-center rounded-lg border px-6 text-body font-bold transition ${
            tab.selected
              ? "border-accent bg-white text-accent shadow-[0_0_0_3px_rgb(36_130_197/0.12)]"
              : "border-line bg-white text-foreground/75 hover:border-accent hover:text-accent"
          }`}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}

export function TradeWorkspaceSkeleton() {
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
