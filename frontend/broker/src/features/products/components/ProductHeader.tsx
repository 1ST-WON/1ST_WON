import Link from "@/shared/ui/Link";
import { ChevronLeftIcon } from "@/shared/ui/icons";
import { PageHeader } from "@/shared/ui/PageHeader";
import type { Product } from "../store";

export type ProductTab = "terms" | "structure" | "limit";

const TABS: Array<{
  key: ProductTab;
  label: string;
  requirementId: string;
  path: string;
}> = [
  { key: "terms", label: "발행 조건", requirementId: "SEC-012", path: "" },
  {
    key: "structure",
    label: "공동사업 구조",
    requirementId: "SEC-013",
    path: "/structure",
  },
  { key: "limit", label: "청약한도", requirementId: "SEC-014", path: "/limit" },
];

export function ProductHeader({
  product,
  current,
}: {
  product: Product;
  current: ProductTab;
}) {
  const { application, settings } = product;
  const done: Record<ProductTab, boolean> = {
    terms: Boolean(settings.terms),
    structure: Boolean(settings.structure),
    limit: Boolean(settings.subscriptionLimit),
  };
  const currentTab = TABS.find((tab) => tab.key === current);

  return (
    <>
      <PageHeader
        breadcrumbs={[
          { label: "홈", href: "/" },
          { label: "상품관리" },
          { label: "상품 목록", href: "/products" },
          { label: application.company.name },
          ...(currentTab ? [{ label: currentTab.label }] : []),
        ]}
        title={application.project.title}
        description={`${application.company.name} · 신청 ${application.id} · ${application.project.category}`}
        actions={
          <>
            <Link
              href={`/offerings/${application.id}`}
              className="flex h-10 items-center rounded-xl bg-accent px-4 text-small font-bold text-white transition hover:brightness-95"
            >
              발행·공시
            </Link>
            <Link
              href={`/applications/${application.id}`}
              className="flex h-10 items-center rounded-xl border border-line bg-white px-4 text-small font-bold text-foreground/80 transition hover:border-accent hover:text-accent"
            >
              신청 상세
            </Link>
            <Link
              href="/products"
              className="flex h-10 items-center gap-1 rounded-xl border border-line bg-white px-4 text-small font-bold text-foreground/80 transition hover:border-accent hover:text-accent"
            >
              <ChevronLeftIcon className="h-4 w-4" />
              목록으로
            </Link>
          </>
        }
      />

      <nav aria-label="상품 설정 단계" className="-mt-1 overflow-x-auto">
        <ol className="flex min-w-max gap-1 rounded-2xl border border-line bg-white p-1.5 shadow-card">
          {TABS.map((tab, index) => {
            const active = tab.key === current;
            return (
              <li key={tab.key} className="flex-1">
                <Link
                  href={`/products/${application.id}${tab.path}`}
                  aria-current={active ? "page" : undefined}
                  className={`flex h-11 items-center justify-center gap-2 rounded-xl px-5 text-body font-bold transition ${
                    active
                      ? "bg-accent text-white"
                      : "text-foreground/70 hover:bg-[#f1f5fb] hover:text-accent"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`flex h-5 w-5 items-center justify-center rounded-full text-caption ${
                      active
                        ? "bg-white/25 text-white"
                        : done[tab.key]
                          ? "bg-emerald-500 text-white"
                          : "bg-[#eef1f5] text-foreground/60"
                    }`}
                  >
                    {done[tab.key] ? "✓" : index + 1}
                  </span>
                  {tab.label}
                  <span className="sr-only">
                    {done[tab.key] ? "(완료)" : "(미완료)"}
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
      </nav>

      {settings.lockedReason && (
        <p
          role="status"
          className="-mt-1 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#f0d9a8] bg-[#fff8e6] px-4 py-3 text-small font-medium text-[#8a5a00]"
        >
          {settings.lockedReason}
          <Link
            href={`/offerings/${application.id}`}
            className="font-bold underline underline-offset-4"
          >
            증권신고서 보기
          </Link>
        </p>
      )}
    </>
  );
}
