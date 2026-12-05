import { LiveSecurities } from "@/features/chain-admin/components/LiveSecurities";

export default function SecuritiesPage(_props: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <LiveSecurities />;
}
