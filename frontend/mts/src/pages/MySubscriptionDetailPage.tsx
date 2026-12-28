import { useLocation, useNavigate, useParams } from "react-router-dom";
import { MySubscriptionDetail } from "@/features/offering/components/MySubscriptionHistory";

export default function MySubscriptionDetailPage() {
  const { subscriptionId = "" } = useParams();
  const { state } = useLocation();
  const navigate = useNavigate();
  return (
    <MySubscriptionDetail
      id={subscriptionId}
      guided={state?.guided === true}
      back={() =>
        state?.fromMySubscriptions
          ? void navigate(-1)
          : void navigate("/subscriptions?tab=mine", { replace: true })
      }
    />
  );
}
