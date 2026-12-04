import { Suspense } from "react";
import {
  CompanyWorkspace,
  CompanyWorkspaceSkeleton,
} from "@/features/companies/components/CompanyWorkspace";

export default function CompaniesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<CompanyWorkspaceSkeleton />}>
      <CompanyWorkspace searchParams={searchParams} />
    </Suspense>
  );
}
