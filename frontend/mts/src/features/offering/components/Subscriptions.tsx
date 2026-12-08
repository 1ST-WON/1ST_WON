import { presentationEnabled } from "@/shared/api/presentationOfferings";
import { useSearchParams } from "react-router-dom";
import { useTokenList } from "@/features/trading/hooks/useTokenList";
import { MySubscriptionList } from "./MySubscriptionHistory";
import DemoOfferingList from "./DemoOfferingList";
import PublicOfferingList from "./PublicOfferingList";
import GrowthStories from "./GrowthStories";
import "./subscriptions.css";

export default function Subscriptions() {
  const { navigate } = useTokenList();
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") === "mine" ? "mine" : "open";
  const showPublic = !presentationEnabled && params.get("catalog") === "public";

  function switchCatalog() {
    setParams((current) => {
      const updated = new URLSearchParams(current);
      updated.delete("page");
      if (showPublic) updated.delete("catalog");
      else updated.set("catalog", "public");
      return updated;
    });
  }

  const setTab = (next: "open" | "mine") =>
    setParams(
      (current) => {
        const updated = new URLSearchParams(current);
        if (next === "mine") updated.set("tab", "mine");
        else {
          updated.delete("tab");
          updated.delete("offering");
        }
        return updated;
      },
      { replace: true },
    );

  return (
    <main className="products-page sub-page">
      <div className="issue-heading">
        <h1>청약</h1>
        <button className="small-action" onClick={() => navigate("tokens")}>
          투자계약증권 시세
        </button>
      </div>
      <div className="sub-tabs" role="tablist" aria-label="청약 메뉴">
        <button
          role="tab"
          aria-selected={tab === "open"}
          onClick={() => setTab("open")}
        >
          청약 신청
        </button>
        <button
          role="tab"
          aria-selected={tab === "mine"}
          onClick={() => setTab("mine")}
        >
          내 청약 내역
        </button>
      </div>

      {tab === "open" && (
        <>
          {showPublic ? <PublicOfferingList /> : <DemoOfferingList />}
          {!presentationEnabled && (
            <div className="sub-actions">
              <button className="small-action" onClick={switchCatalog}>
                {showPublic ? "시연 상품 보기" : "실제 공모 보기"}
              </button>
            </div>
          )}
        </>
      )}

      {tab === "mine" && (
        <MySubscriptionList onViewOfferings={() => setTab("open")} />
      )}

      <GrowthStories />
    </main>
  );
}
