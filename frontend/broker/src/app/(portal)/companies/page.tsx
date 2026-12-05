import { LiveCompanyReviews } from "@/features/companies/components/LiveCompanyReviews";

export default function CompaniesPage({
  searchParams: _searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <LiveCompanyReviews />;
}
