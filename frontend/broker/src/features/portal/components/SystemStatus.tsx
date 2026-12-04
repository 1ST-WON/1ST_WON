import Link from "@/shared/ui/Link";
import { Card } from "@/shared/ui/Card";
import { ChevronRightIcon } from "@/shared/ui/icons";
import { serviceStatuses } from "../data";

export function SystemStatus() {
  const allHealthy = serviceStatuses.every((service) => service.healthy);

  return (
    <Card>
      <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
        <h2 className="whitespace-nowrap text-lead font-bold">
          시스템 운영 현황
          <span className="sr-only">
            {" "}
            ({allHealthy ? "정상 운영" : "점검 필요"})
          </span>
        </h2>
        <ul className="flex flex-wrap items-center divide-x divide-line">
          {serviceStatuses.map((service) => (
            <li
              key={service.name}
              className="flex items-center gap-2.5 whitespace-nowrap px-6 text-body text-foreground/85 first:pl-0"
            >
              <span
                aria-hidden="true"
                className={`h-2 w-2 rounded-full ${service.healthy ? "bg-emerald-500" : "bg-up"}`}
              />
              {service.name}
              <span className="sr-only">
                {service.healthy ? "정상" : "장애"}
              </span>
            </li>
          ))}
        </ul>
        <Link
          href="/system-status"
          className="ml-auto flex h-9 shrink-0 items-center gap-1 rounded-full border border-line px-4 text-small font-bold transition hover:border-brand hover:text-brand"
        >
          상세보기
          <ChevronRightIcon className="h-3.5 w-3.5" />
        </Link>
      </div>
    </Card>
  );
}
