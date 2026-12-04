import { Suspense } from "react";
import {
  NoticesSkeleton,
  NoticesWorkspace,
} from "@/features/portal/components/NoticesWorkspace";

export default function NoticesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<NoticesSkeleton />}>
      <NoticesWorkspace searchParams={searchParams} />
    </Suspense>
  );
}
