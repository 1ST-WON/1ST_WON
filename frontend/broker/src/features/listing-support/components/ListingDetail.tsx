import { asyncView } from "@/shared/ui/asyncView";
import { read } from "@/shared/api/portal";
import { formatKstDateTime, kstDateKey } from "@/shared/lib/datetime";
import { formatUnits } from "@/shared/lib/money";
import { shorten, tokenAddressOf } from "@/features/token-issuance/chain";

import {
  MINT_METHOD,
  NETWORK,
  TOKEN_STANDARD,
} from "@/features/token-issuance/types";
import { marketInfoOf } from "../market";
import {
  assetTypeOf,
  supportReferenceOf,
  versionOf,
  type ListingRow,
} from "../store";
import { LISTING_STATUS_LABELS } from "../types";
import { ListingDetailClient, type ListingView } from "./ListingDetailClient";

const dash = "-";

async function buildView(row: ListingRow): Promise<ListingView> {
  const { listing, application, units } = row;
  const status = listing.status;

  const tradeLabel =
    status === "TRADABLE"
      ? "거래 가능"
      : status === "RESTRICTED"
        ? "거래 제한 (신규 주문 불가)"
        : status === "CLOSED"
          ? "거래 종료 (신규 주문 불가)"
          : "발행 확정 전 (신규 주문 불가)";

  return {
    code: listing.code,
    name: listing.name,
    status,
    left: [
      ["종목코드", listing.code],
      ["종목명", listing.name],
      ["기업명", application.company.name],
      ["기초자산 유형", assetTypeOf(application)],
      ["거래소구분", listing.exchange],
      ["발행총수", formatUnits(units)],
    ],
    right: [
      ["종목 등록일", kstDateKey(listing.registeredAt)],
      [
        "거래 가능 전환일",
        listing.tradableAt ? kstDateKey(listing.tradableAt) : dash,
      ],
      ["거래 종료일", listing.closedAt ? kstDateKey(listing.closedAt) : dash],
    ],
    tradingRows: [
      ["거래 상태", `${LISTING_STATUS_LABELS[status]} · ${tradeLabel}`],
      ["거래소구분", listing.exchange],
      [
        "거래 가능 전환",
        listing.tradableAt ? formatKstDateTime(listing.tradableAt) : dash,
      ],
      ["거래 제한 사유", listing.restrictReason ?? dash],
      ["거래 종료일", listing.closedAt ? kstDateKey(listing.closedAt) : dash],
    ],
    tradeAction: {
      activate:
        status === "NOT_TRADABLE" &&
        (
          await read<
            typeof import("@/features/token-issuance/store").issuanceOf
          >("features/token-issuance/store/issuanceOf", listing.applicationId)
        )?.status === "CONFIRMED",
      restrict: status === "TRADABLE",
      resume: status === "RESTRICTED",
    },
    infoRows: [
      ["종목코드", listing.code],
      ["종목명", listing.name],
      ["기초자산", application.project.title],
      ["기초자산 유형", assetTypeOf(application)],
      ["증권 유형", "투자계약증권"],
      ["발행총수", formatUnits(units)],
      [
        "네트워크 / 토큰 표준",
        `${NETWORK} / ${TOKEN_STANDARD} (${MINT_METHOD})`,
      ],
      [
        "토큰 컨트랙트 주소",
        `${shorten(tokenAddressOf(listing.productNo))} (시연용 값)`,
      ],
      ["종목 등록", formatKstDateTime(listing.registeredAt)],
    ],
    version: versionOf(listing),
    // 시연용 값은 개발 환경에서만 내려보낸다.
    demoSupportReference: import.meta.env.DEV
      ? supportReferenceOf(listing.productNo)
      : undefined,
    history: listing.history,
    market: marketInfoOf(listing.code, application.offer.unitPriceWon),
  };
}

export const ListingDetail = asyncView(async function ListingDetail({
  row,
}: {
  row: ListingRow;
}) {
  const view = await buildView(row);
  // 상태가 바뀌면 탭과 대화상자 상태를 서버 값으로 다시 맞춘다.
  return (
    <ListingDetailClient
      key={`${view.code}-${view.status}-${view.history.length}`}
      view={view}
    />
  );
});
