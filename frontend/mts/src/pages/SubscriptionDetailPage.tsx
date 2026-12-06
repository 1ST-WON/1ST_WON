import { useParams } from "react-router-dom";
import PublicOfferingDetail from "@/features/offering/components/PublicOfferingDetail";
import SubscriptionDetail from "@/features/offering/components/SubscriptionDetail";

export default function SubscriptionDetailPage() {
  const { offeringId = "" } = useParams();
  return /^WO\d+$/.test(offeringId) ? (
    <SubscriptionDetail key={offeringId} id={offeringId} />
  ) : (
    <PublicOfferingDetail key={offeringId} id={offeringId} />
  );
}
