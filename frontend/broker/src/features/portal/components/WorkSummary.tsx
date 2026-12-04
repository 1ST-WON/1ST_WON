import Link from "@/shared/ui/Link";
import { Card } from "@/shared/ui/Card";
import {
  ChevronRightIcon,
  ClipboardCheckIcon,
  FileTextIcon,
  LayersIcon,
  UsersIcon,
} from "@/shared/ui/icons";
import { workSummary, type SummaryIcon } from "../data";

const icons: Record<SummaryIcon, typeof FileTextIcon> = {
  issue: FileTextIcon,
  review: ClipboardCheckIcon,
  subscribe: UsersIcon,
  allocate: LayersIcon,
};

export function WorkSummary() {
  return (
    <Card
      className="flex flex-col"
      title={
        <span className="flex items-center gap-2.5">
          업무 현황
          <span aria-hidden="true" className="h-3.5 w-px bg-line" />
          <span className="text-small font-normal text-muted">금일</span>
        </span>
      }
    >
      <ul className="flex-1 divide-y divide-line">
        {workSummary.map(({ label, count, icon, href }) => {
          const Icon = icons[icon];
          return (
            <li key={label}>
              <Link
                href={href}
                className="group flex items-center gap-3 py-2.5 text-body transition-colors hover:text-brand"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-soft text-brand">
                  <Icon className="h-[18px] w-[18px]" />
                </span>
                <span className="flex-1 font-medium">{label}</span>
                <span className="font-bold tabular-nums text-brand">
                  {count}건
                </span>
                <ChevronRightIcon className="h-4 w-4 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-accent" />
              </Link>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
