import { useState } from "react";
import { Icon } from "@/shared/components/Icon";
import { Hero } from "@/features/home/components/HomeScreen";
import { RotatingBanner } from "@/features/home/components/HomeExtras";
import { useTokenList } from "../hooks/useTokenList";
import SubscriptionGuideSheet from "./SubscriptionGuideSheet";
import { TokenList } from "./TokenHome";
import "./products.css";

export default function TokenHub() {
  const list = useTokenList();
  const [guideOpen, setGuideOpen] = useState(false);

  return (
    <main className="my-page">
      <RotatingBanner className="discover-banner" />
      <section className="welcome-section" aria-label="투자계약증권 시작하기">
        <Hero openAuth={() => list.navigate("auth")} />
        <div className="guide-pair">
          <button className="guide-card" onClick={() => setGuideOpen(true)}>
            <span>
              <small>
                투자계약증권이
                <br />
                처음이라면?
              </small>
              <strong>청약 가이드</strong>
              <em>
                살펴보기 <Icon name="chevron" size={14} />
              </em>
            </span>
            <img
              src={`${import.meta.env.BASE_URL}images/subscription-guide-trim.png`}
              alt=""
              aria-hidden="true"
            />
          </button>
          <button
            className="guide-card"
            onClick={() => list.navigate("subscriptions")}
          >
            <span>
              <small>
                투자하고 싶은 사업을
                <br />
                찾았다면?
              </small>
              <strong>청약 신청</strong>
              <em>
                신청하기 <Icon name="chevron" size={14} />
              </em>
            </span>
            <img
              src={`${import.meta.env.BASE_URL}images/subscription-apply.png`}
              alt=""
              aria-hidden="true"
            />
          </button>
        </div>
        {guideOpen && (
          <SubscriptionGuideSheet onClose={() => setGuideOpen(false)} />
        )}
      </section>
      <TokenList {...list} />
    </main>
  );
}
