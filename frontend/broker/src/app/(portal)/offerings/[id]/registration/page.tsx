import { Suspense } from "react";
import { RegistrationView } from "@/features/issuance/components/RegistrationView";
import { OfferingViewSkeleton } from "@/features/offerings/components/OfferingHeader";

export default function RegistrationPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<OfferingViewSkeleton />}>
      <RegistrationView params={params} />
    </Suspense>
  );
}
