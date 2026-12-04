import Link from "@/shared/ui/Link";
import { notices, serviceStatuses } from "@/features/portal/data";
import { PageHeader } from "@/shared/ui/PageHeader";
import { StatusText } from "@/shared/ui/StatusText";

export default function SystemStatusPage() {
  const allHealthy = serviceStatuses.every((service) => service.healthy);
  const maintenance = notices.filter((notice) => notice.tag === "점검");

  return (
    <>
      <PageHeader
        breadcrumbs={[
          { label: "홈", href: "/dashboard" },
          { label: "시스템 안내" },
        ]}
        title="시스템 운영 현황"
      />

      <section
        aria-label="서비스 상태"
        className="rounded-2xl border border-line bg-white px-6 py-5 shadow-card"
      >
        <h2 className="flex items-center gap-3 text-lead font-bold">
          서비스 상태
          <StatusText tone={allHealthy ? "done" : "fail"}>
            {allHealthy ? "전체 정상 운영" : "점검 필요"}
          </StatusText>
        </h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[720px] text-small">
            <thead>
              <tr className="bg-[#f1f4f9] text-muted">
                <th scope="col" className="px-4 py-3 text-left font-medium">
                  서비스
                </th>
                <th scope="col" className="px-2 py-3 text-left font-medium">
                  상태
                </th>
                <th scope="col" className="px-2 py-3 text-left font-medium">
                  설명
                </th>
                <th scope="col" className="px-2 py-3 text-right font-medium">
                  응답 시간
                </th>
                <th scope="col" className="px-4 py-3 text-center font-medium">
                  최근 확인
                </th>
              </tr>
            </thead>
            <tbody>
              {serviceStatuses.map((service) => (
                <tr
                  key={service.name}
                  className="border-b border-line/70 last:border-0"
                >
                  <td className="whitespace-nowrap px-4 py-4 font-bold">
                    {service.name}
                  </td>
                  <td className="px-2 py-4">
                    <StatusText tone={service.healthy ? "done" : "fail"}>
                      {service.healthy ? "정상" : "장애"}
                    </StatusText>
                  </td>
                  <td className="px-2 py-4 text-foreground/80">
                    {service.detail}
                  </td>
                  <td className="whitespace-nowrap px-2 py-4 text-right tabular-nums">
                    {service.latencyMs}ms
                  </td>
                  <td className="whitespace-nowrap px-4 py-4 text-center tabular-nums text-muted">
                    {service.lastCheckedAt}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section
        aria-label="점검 공지"
        className="rounded-2xl border border-line bg-white px-6 py-5 shadow-card"
      >
        <h2 className="text-lead font-bold">점검 공지</h2>
        {maintenance.length === 0 ? (
          <p className="py-10 text-center text-body text-muted">
            등록된 점검 공지가 없습니다.
          </p>
        ) : (
          <ul className="mt-2 divide-y divide-line">
            {maintenance.map((notice) => (
              <li key={notice.id}>
                <Link
                  href={`/notices?tag=점검&id=${notice.id}`}
                  className="flex items-center gap-3 py-3.5 text-body transition-colors hover:text-brand"
                >
                  <span className="shrink-0 font-medium text-up">
                    [{notice.tag}]
                  </span>
                  <span className="min-w-0 flex-1 truncate font-medium">
                    {notice.title}
                  </span>
                  <time className="shrink-0 text-small tabular-nums text-muted">
                    {notice.date}
                  </time>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
