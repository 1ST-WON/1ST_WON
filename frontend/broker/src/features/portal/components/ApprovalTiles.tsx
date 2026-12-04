import Link from "@/shared/ui/Link";
import { Card } from "@/shared/ui/Card";
import { ArrowRightIcon, ChevronRightIcon } from "@/shared/ui/icons";
import { approvalTiles, type ApprovalTile } from "../data";

const toneStyles: Record<ApprovalTile["tone"], string> = {
  blue: "text-brand",
  violet: "text-foreground",
  red: "text-up",
};

export function ApprovalTiles() {
  return (
    <Card
      className="flex flex-col"
      title="결재/요청"
      action={
        <Link
          href="/applications?status=PENDING_APPROVAL"
          aria-label="결재/요청 더보기"
          className="text-muted transition-colors hover:text-brand"
        >
          <ChevronRightIcon className="h-5 w-5" />
        </Link>
      }
    >
      <ul className="grid flex-1 grid-cols-3 divide-x divide-line">
        {approvalTiles.map(({ label, count, tone, href }) => (
          <li key={label}>
            <Link
              href={href}
              className="flex h-full flex-col items-center justify-center gap-1.5 px-2 py-2 transition-colors hover:bg-brand-soft/60"
            >
              <span className={`font-bold tabular-nums ${toneStyles[tone]}`}>
                <span className="text-display leading-none">{count}</span>
                <span className="ml-0.5 text-caption">건</span>
              </span>
              <span className="text-small font-medium text-foreground/80">
                {label}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <Link
        href="/applications?status=PENDING_APPROVAL"
        className="mt-3 flex h-11 items-center justify-center gap-1.5 rounded-lg bg-brand-soft text-small font-bold text-brand transition-colors hover:bg-brand hover:text-white"
      >
        결재함 바로가기
        <ArrowRightIcon className="h-4 w-4" />
      </Link>
    </Card>
  );
}
