import { Icon } from "@/shared/components/Icon";
import { formatWon, percentage } from "@/shared/lib/money";
import type { CatalogOffering } from "@/features/offering/hooks/offeringContext";
import type { ProductQuote } from "../mocks/productQuotes";
import { QuoteChange, sectorMarks } from "./QuoteValue";
import "./token-all.css";

export type CatalogItem =
  (ProductQuote & { kind: "quote" }) | (CatalogOffering & { kind: "offering" });

export default function CatalogRow({
  item,
  favorite,
  onOpen,
  onFavorite,
  favoriteList = false,
}: {
  item: CatalogItem;
  favorite: boolean;
  onOpen: () => void;
  onFavorite: () => void;
  favoriteList?: boolean;
}) {
  return (
    <li>
      <button className="tall-row" onClick={onOpen}>
        <span className="tall-mark" aria-hidden="true">
          {sectorMarks[item.category] ?? "🏭"}
        </span>
        <span className="tall-name">
          <strong>{item.issuer}</strong>
          <small>{item.name}</small>
          <small>
            {item.id} <i>•</i>{" "}
            {item.kind === "quote"
              ? favoriteList
                ? "유통 중"
                : "시세 거래"
              : item.status}
          </small>
        </span>
        <span className="tall-value">
          {item.kind === "quote" ? (
            <>
              <QuoteChange value={item.rate} />
              <small>{formatWon(item.price)}</small>
            </>
          ) : (
            <>
              <strong>
                {String(percentage(item.subscribed, item.total))}%
              </strong>
              <small>모집 달성률</small>
            </>
          )}
        </span>
      </button>
      <button
        className="tall-heart"
        aria-pressed={favorite}
        aria-label={`${item.issuer} 관심기업 ${favorite ? "해제" : "추가"}`}
        onClick={onFavorite}
      >
        <Icon name="heart" size={26} />
      </button>
    </li>
  );
}
