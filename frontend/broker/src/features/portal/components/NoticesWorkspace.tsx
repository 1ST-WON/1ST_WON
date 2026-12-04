import { asyncView } from "@/shared/ui/asyncView";
import Link from "@/shared/ui/Link";
import { PageHeader } from "@/shared/ui/PageHeader";
import { NOTICE_TAGS, notices, type NoticeTag } from "../data";

type RawSearchParams = Record<string, string | string[] | undefined>;

function single(value: string | string[] | undefined): string | undefined {
  const first = Array.isArray(value) ? value[0] : value;
  return first?.trim() || undefined;
}

function hrefOf(tag: NoticeTag | undefined, id?: string): string {
  const params = new URLSearchParams();
  if (tag) params.set("tag", tag);
  if (id) params.set("id", id);
  const search = params.toString();
  return search ? `/notices?${search}` : "/notices";
}

export const NoticesWorkspace = asyncView(async function NoticesWorkspace({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const raw = await searchParams;
  const tagParam = single(raw.tag);
  const tag = NOTICE_TAGS.find((item) => item === tagParam);
  const list = tag ? notices.filter((notice) => notice.tag === tag) : notices;
  const selected =
    notices.find((notice) => notice.id === single(raw.id)) ?? list[0] ?? null;
  const counts = {
    ALL: notices.length,
    announcements: notices.filter((notice) => notice.tag === "안내").length,
    maintenance: notices.filter((notice) => notice.tag === "점검").length,
  };
  const tabs: Array<{
    key: NoticeTag | undefined;
    label: string;
    count: number;
  }> = [
    { key: undefined, label: "전체", count: counts.ALL },
    { key: "안내", label: "안내", count: counts.announcements },
    { key: "점검", label: "점검", count: counts.maintenance },
  ];

  return (
    <>
      <PageHeader
        breadcrumbs={[
          { label: "홈", href: "/dashboard" },
          { label: "공지사항" },
        ]}
        title="공지사항"
      />

      <nav aria-label="공지 구분" className="border-b border-line">
        <ul className="flex flex-wrap">
          {tabs.map((item, index) => {
            const active = item.key === tag;
            return (
              <li key={item.label} className="flex items-stretch">
                {index > 0 && (
                  <span aria-hidden="true" className="my-3 w-px bg-line" />
                )}
                <Link
                  href={hrefOf(item.key)}
                  aria-current={active ? "page" : undefined}
                  className={`-mb-px flex items-center gap-2 border-b-[3px] px-7 py-3 text-lead transition-colors ${
                    active
                      ? "border-accent font-bold text-accent"
                      : "border-transparent font-medium text-foreground/75 hover:text-accent"
                  }`}
                >
                  {item.label}
                  <span className="tabular-nums">{item.count}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(420px,0.9fr)_minmax(0,1.3fr)]">
        <section
          aria-label="공지 목록"
          className="rounded-2xl border border-line bg-white px-4 py-5 shadow-card"
        >
          <h2 className="flex items-baseline gap-3 px-3 text-title font-bold">
            공지 목록
            <span className="text-small font-normal text-muted">
              총 {list.length}건
            </span>
          </h2>
          {list.length === 0 ? (
            <p className="py-20 text-center text-body text-muted">
              공지가 없습니다.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-line/70">
              {list.map((notice) => {
                const active = notice.id === selected?.id;
                return (
                  <li key={notice.id}>
                    <Link
                      href={hrefOf(tag, notice.id)}
                      scroll={false}
                      aria-current={active ? "true" : undefined}
                      className={`flex items-center gap-3 px-3 py-3.5 text-body transition-colors ${active ? "bg-[#dcebf6]" : "hover:bg-[#f7f9fd]"}`}
                    >
                      <span
                        className={`shrink-0 font-medium ${notice.tag === "점검" ? "text-up" : "text-brand"}`}
                      >
                        [{notice.tag}]
                      </span>
                      <span className="min-w-0 flex-1 truncate font-bold">
                        {notice.title}
                      </span>
                      <time className="shrink-0 text-small tabular-nums text-muted">
                        {notice.date}
                      </time>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {selected ? (
          <article
            aria-label="공지 상세"
            className="rounded-2xl border border-line bg-white px-7 py-6 shadow-card"
          >
            <p
              className={`text-small font-bold ${selected.tag === "점검" ? "text-up" : "text-brand"}`}
            >
              [{selected.tag}]
            </p>
            <h2 className="mt-1 text-title font-bold">{selected.title}</h2>
            <p className="mt-2 flex gap-3 text-small text-muted">
              <span>{selected.writer}</span>
              <time className="tabular-nums">{selected.date}</time>
            </p>
            <div className="mt-5 flex flex-col gap-3 border-t border-line pt-5 text-body leading-relaxed text-foreground/90">
              {selected.body.map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
            </div>
          </article>
        ) : (
          <section className="flex min-h-[200px] items-center justify-center rounded-2xl border border-line bg-white text-body text-muted shadow-card">
            목록에서 공지를 선택하면 내용이 표시됩니다.
          </section>
        )}
      </div>
    </>
  );
});

export function NoticesSkeleton() {
  return (
    <>
      <div className="h-[100px] animate-pulse rounded-2xl bg-white/60" />
      <div className="h-[420px] animate-pulse rounded-2xl border border-line bg-white shadow-card" />
    </>
  );
}
