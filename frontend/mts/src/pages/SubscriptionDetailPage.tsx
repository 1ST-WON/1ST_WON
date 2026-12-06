import { useParams } from "react-router-dom";
import SubscriptionDetail from "@/features/offering/components/SubscriptionDetail";

export default function SubscriptionDetailPage() {
  const { offeringId = "" } = useParams();
  return <SubscriptionDetail key={offeringId} id={offeringId} />;
}
