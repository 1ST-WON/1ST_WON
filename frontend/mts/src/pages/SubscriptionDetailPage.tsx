import { useParams, useSearchParams } from "react-router-dom";
import {
  presentationEnabled,
  presentationOfferings,
} from "@/shared/api/presentationOfferings";
import { wattOn } from "@/shared/api/wattOn";
import PublicOfferingDetail from "@/features/offering/components/PublicOfferingDetail";
import SubscriptionDetail from "@/features/offering/components/SubscriptionDetail";

const qaWattOnOfferingId = "21900000-0000-4000-8000-000000000004";

export default function SubscriptionDetailPage() {
  const { offeringId = "" } = useParams();
  const [params] = useSearchParams();
  if (params.get("guide") === "reviewer" && !/^WO\d+$/.test(offeringId)) {
    return <PublicOfferingDetail key={offeringId} id={offeringId} />;
  }

  const presentation = presentationOfferings.find(
    (item) =>
      (presentationEnabled ||
        (item.mockId === "WO101" && params.get("guide") === "wo101")) &&
      (item.offeringId === offeringId || item.mockId === offeringId),
  );

  if (presentation) {
    return (
      <SubscriptionDetail
        key={offeringId}
        id={presentation.mockId}
        liveOfferingId={presentation.offeringId}
      />
    );
  }

  const useWattOn =
    offeringId === wattOn.mockId ||
    offeringId === wattOn.offeringId ||
    (import.meta.env.DEV && offeringId === qaWattOnOfferingId);

  if (useWattOn) {
    return (
      <SubscriptionDetail
        key={offeringId}
        id={wattOn.mockId}
        liveOfferingId={
          offeringId === wattOn.mockId ? wattOn.offeringId : offeringId
        }
      />
    );
  }

  return /^WO\d+$/.test(offeringId) ? (
    <SubscriptionDetail key={offeringId} id={offeringId} />
  ) : (
    <PublicOfferingDetail key={offeringId} id={offeringId} />
  );
}
