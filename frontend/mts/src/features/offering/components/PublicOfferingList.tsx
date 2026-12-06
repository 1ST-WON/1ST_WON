import { useNavigate } from "react-router-dom";
import { useTokenList } from "@/features/trading/hooks/useTokenList";
import { useMtsRead } from "@/shared/api/useMtsRead";
import {
  ReadPages,
  ReadState,
  useReadPage,
} from "@/shared/components/ReadState";
import { formatInteger, formatWon } from "@/shared/lib/money";
import { listPublicOfferings } from "../api/publicOfferings";

export const offeringDate = new Intl.DateTimeFormat("ko-KR", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Seoul",
});

export default function PublicOfferingList() {
  const { page, setPage } = useReadPage();
  const { navigate } = useTokenList();
  const router = useNavigate();
  const offerings = useMtsRead(["offerings", page], (token, signal) =>
    listPublicOfferings(token, page, signal),
  );
  if (!offerings.data) {
    return (
      <ReadState
        pending={offerings.isPending}
        error={offerings.error}
        onLogin={() => navigate("auth")}
        onRetry={() => void offerings.refetch()}
        missing="공모 목록을 찾을 수 없어요."
      />
    );
  }

  return (
    <>
      <ul className="sub-grid">
        {offerings.data.items.map((item) => (
          <li className="pcard" key={item.offeringId}>
            <button
              className="pcard-main"
              onClick={() =>
                void router(`/subscriptions/${item.offeringId}`, {
                  state: { fromOfferingList: true },
                })
              }
            >
              <span className="pcard-photo">
                <img
                  src={`${import.meta.env.BASE_URL}images/subscription-apply.png`}
                  alt=""
                />
                <span className="pcard-chip">공개 공모</span>
              </span>
              <small>투자계약증권</small>
              <strong>{item.title}</strong>
              <span className="pcard-rate">
                <span className="pcard-rate-head">
                  <small>1좌 가격</small>
                  <b>{formatWon(BigInt(item.unitPrice))}</b>
                </span>
                <small>
                  목표 {formatInteger(BigInt(item.targetQuantity))}좌
                </small>
                <small>
                  {offeringDate.format(new Date(item.opensAt))} ~{" "}
                  {offeringDate.format(new Date(item.closesAt))}
                </small>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {!offerings.data.items.length && (
        <p className="sub-empty" role="status">
          조회된 공모가 없어요.
        </p>
      )}
      <ReadPages {...offerings.data} setPage={setPage} />
    </>
  );
}
