import { Suspense } from "react";
import {
  TermsWorkspace,
  TermsWorkspaceSkeleton,
} from "@/features/offering-terms/components/TermsWorkspace";

export default function ProductsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<TermsWorkspaceSkeleton />}>
      <TermsWorkspace searchParams={searchParams} />
    </Suspense>
  );
}
