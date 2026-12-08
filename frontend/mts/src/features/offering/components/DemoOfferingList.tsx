import { useAuth } from "@/features/auth/hooks/useAuth";
import {
  presentationEnabled,
  presentationOfferings,
} from "@/shared/api/presentationOfferings";
import { ReadState } from "@/shared/components/ReadState";
import { useMtsRead } from "@/shared/api/useMtsRead";
import { listPublicOfferings } from "../api/publicOfferings";
import {
  hasAcceptedSubscription,
  listSubscriptions,
} from "../api/subscriptions";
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
  const { favorites, toggleFavorite, navigate, asOf } = useTokenList();
  const { session } = useAuth();
  const offerings = useMtsRead(
    ["offerings", 0],
    (token, signal) => listPublicOfferings(token, 0, signal),
    presentationEnabled,
  );
  const subscriptions = presentationOfferings.filter(
    (item) => item.action === "subscribe",
  );
  const published = (offerings.data?.items ?? [])
    .filter((offer) =>
      subscriptions.some((item) => item.offeringId === offer.offeringId),
    )
    .filter((offer) => asOf < Date.parse(offer.closesAt))
    .sort(
      (first, second) => Date.parse(second.opensAt) - Date.parse(first.opensAt),
    );
  const liveOfferingId = published[0]?.offeringId;
  const ownSubscriptions = useMtsRead(
    ["subscriptions", liveOfferingId ?? "", 0],
    (token, signal) => listSubscriptions(token, 0, signal, liveOfferingId),
    presentationEnabled && Boolean(liveOfferingId),
  );
  const subscribed = hasAcceptedSubscription(
    ownSubscriptions.data?.items ?? [],
  );
  const rows = items.flatMap<{ item: Offering; id: string; live: boolean }>(
    (item) => {
      if (!presentationEnabled) return [{ item, id: item.id, live: false }];
      if (item.id === "WO303") {
        return [{ item: { ...item, status: "예정" }, id: item.id, live: true }];
      }
      const presentation = subscriptions.find(
        (product) => product.mockId === item.id,
      );
      if (!presentation) return [];
      const offer = published[0];
      if (session && !offer) return [];
      if (!offer) return [{ item, id: presentation.mockId, live: true }];
      const openTime = Date.parse(offer.opensAt);
      const closeTime = Date.parse(offer.closesAt);
      const status =
        asOf < openTime ? "예정" : asOf < closeTime ? "진행중" : "마감";
      if (status === "마감") return [];
      const totalAmount = amountForUnits(
        BigInt(offer.targetQuantity),
        BigInt(offer.unitPrice),
      );
      return [
        {
          item: {
            ...item,
            status,
            totalAmount,
            daysLeft: Math.ceil((closeTime - asOf) / 86_400_000),
          } satisfies Offering,
          id: offer.offeringId,
          live: true,
        },
      ];
    },
  );
  return (
    <>
      {presentationEnabled && session && !offerings.data && (
        <ReadState
          pending={offerings.isPending}
          error={offerings.error}
          onLogin={() => navigate("auth")}
          onRetry={() => void offerings.refetch()}
          missing="공개된 공모를 조회할 수 없어요."
        />
      )}
      <ul className="sub-grid">
        {rows.map(({ item, id, live }) => {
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
                onClick={() => navigate("subscriptions/" + id)}
              >
                <span className="pcard-photo">
                  <img
                    src={`${import.meta.env.BASE_URL}${item.detail.image}`}
                    alt=""
                  />
                  <span className="pcard-chip">
                    {presentationEnabled && id === liveOfferingId && subscribed
                      ? "청약 완료"
                      : live && !session && item.id !== "WO303"
                        ? "투자계약증권"
                        : chip(item)}
                  </span>
                </span>
                <small>{item.category}</small>
                <strong>{item.detail.headline.replaceAll("\n", " ")}</strong>
                <span className="pcard-issuer">
                  {item.issuer} <Icon name="chevron" size={13} />
                </span>
                <span className="pcard-rate">
                  {live ? (
                    <span className="pcard-rate-head">
                      <small>목표 모집액</small>
                      <b>{formatCompactWon(item.totalAmount, 3)}</b>
                    </span>
                  ) : (
                    <>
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
                    </>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}
