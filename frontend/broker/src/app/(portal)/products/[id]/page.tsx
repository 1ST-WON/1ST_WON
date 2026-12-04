import { Suspense } from "react";
import { TermsView } from "@/features/products/components/TermsView";
import { ProductViewSkeleton } from "@/features/products/components/TermsView";

export default function TermsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<ProductViewSkeleton />}>
      <TermsView params={params} />
    </Suspense>
  );
}
