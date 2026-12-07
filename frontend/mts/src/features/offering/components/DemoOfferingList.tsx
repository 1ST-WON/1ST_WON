import { Icon } from "@/shared/components/Icon";
import {
  amountForUnits,
  formatCompactWon,
  percentage,
} from "@/shared/lib/money";
import { useTokenList } from "@/features/trading/hooks/useTokenList";
import { useOfferingDemo } from "../hooks/offeringContext";
import type { Offering } from "../mocks/offerings";
import { offeringLabel } from "../mocks/offerings";

function chip(item: Offering) {
  const label = offeringLabel(item.status);
  if (item.status !== "진행중") return label;
  return `${label} · ${item.daysLeft <= 1 ? "오늘 마감" : `D-${item.daysLeft - 1}`}`;
}

export default function DemoOfferingList() {
  const { items } = useOfferingDemo();
  const { favorites, toggleFavorite, navigate } = useTokenList();
  return (
    <ul className="sub-grid">
      {items.map((item) => {
        const liked = favorites.includes(item.id);
        const rate = `${percentage(item.subscribedUnits, item.totalUnits)}%`;
        return (
          <li key={item.id} className={`pcard status-${item.status}`}>
            <button
              className="pcard-heart"
              aria-label={`${item.issuer} 관심기업 ${liked ? "해제" : "추가"}`}
              aria-pressed={liked}
              onClick={() => toggleFavorite(item.id)}
            >
              <Icon name="heart" size={20} />
            </button>
            <button
              className="pcard-main"
              onClick={() => navigate("subscriptions/" + item.id)}
            >
              <span className="pcard-photo">
                <img
                  src={`${import.meta.env.BASE_URL}${item.detail.image}`}
                  alt=""
                />
                <span className="pcard-chip">{chip(item)}</span>
              </span>
              <small>{item.category}</small>
              <strong>{item.detail.headline.replaceAll("\n", " ")}</strong>
              <span className="pcard-issuer">
                {item.issuer} <Icon name="chevron" size={13} />
              </span>
              <span className="pcard-rate">
                <span className="pcard-rate-head">
                  <small>달성률</small>
                  <b>{rate}</b>
                </span>
                <span
                  className="sub-bar"
                  role="img"
                  aria-label={`모집 달성률 ${rate}`}
                >
                  <i style={{ width: rate }} />
                </span>
                <small>
                  {formatCompactWon(
                    amountForUnits(item.subscribedUnits, item.unitPrice),
                    3,
                  )}{" "}
                  / {formatCompactWon(item.totalAmount, 3)}
                </small>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
