import { Suspense } from "react";
import {
  RegWorkspace,
  RegWorkspaceSkeleton,
} from "@/features/registrations/components/RegWorkspace";

export default function RegistrationsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<RegWorkspaceSkeleton />}>
      <RegWorkspace searchParams={searchParams} />
    </Suspense>
  );
}
