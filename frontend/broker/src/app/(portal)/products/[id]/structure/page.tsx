import { Suspense } from "react";
import { StructureView } from "@/features/products/components/StructureView";
import { ProductViewSkeleton } from "@/features/products/components/TermsView";

export default function StructurePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<ProductViewSkeleton />}>
      <StructureView params={params} />
    </Suspense>
  );
}
