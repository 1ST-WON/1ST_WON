import { Suspense } from "react";
import { LimitView } from "@/features/products/components/LimitView";
import { ProductViewSkeleton } from "@/features/products/components/TermsView";

export default function LimitPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<ProductViewSkeleton />}>
      <LimitView params={params} />
    </Suspense>
  );
}
