import { Suspense } from "react";
import {
  RequestWorkspace,
  RequestWorkspaceSkeleton,
} from "@/features/issuance-requests/components/RequestWorkspace";

export default function IssuanceRequestsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<RequestWorkspaceSkeleton />}>
      <RequestWorkspace searchParams={searchParams} />
    </Suspense>
  );
}
