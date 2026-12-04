import { Suspense } from "react";
import {
  ContractWorkspace,
  ContractWorkspaceSkeleton,
} from "@/features/contracts/components/ContractWorkspace";

export default function ContractsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<ContractWorkspaceSkeleton />}>
      <ContractWorkspace searchParams={searchParams} />
    </Suspense>
  );
}
