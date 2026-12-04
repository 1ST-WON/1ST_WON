import Link from "@/shared/ui/Link";
import { Card, MoreLink } from "@/shared/ui/Card";
import { notices } from "../data";

export function NoticeList() {
  return (
    <Card title="공지사항" action={<MoreLink href="/notices" />}>
      <ul className="divide-y divide-line">
        {notices.slice(0, 4).map((notice) => (
          <li key={notice.id}>
            <Link
              href={`/notices?id=${notice.id}`}
              className="flex items-center gap-2 py-3 text-body transition-colors hover:text-brand"
            >
              <span
                className={`shrink-0 font-medium ${
                  notice.tag === "점검" ? "text-up" : "text-brand"
                }`}
              >
                [{notice.tag}]
              </span>
              <span className="min-w-0 flex-1 truncate font-medium">
                {notice.title}
              </span>
              <time className="shrink-0 text-small tabular-nums text-muted">
                {notice.date.slice(5).replace("-", ".")}
              </time>
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}
