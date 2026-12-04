import { Suspense } from "react";
import {
  IssueWorkspace,
  IssueWorkspaceSkeleton,
} from "@/features/token-issuance/components/IssueWorkspace";

export default function TokenIssuancePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<IssueWorkspaceSkeleton />}>
      <IssueWorkspace searchParams={searchParams} />
    </Suspense>
  );
}
