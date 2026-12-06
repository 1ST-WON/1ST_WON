import {
  formatPercent,
  formatQuantity,
  formatWon,
  ratioPercent,
} from "@/shared/lib/money";
import { useAllocation, useOffering, useSubscriptionTrends } from "../api";
import { Badge, Callout, Card, Empty, Kv, Loaded } from "../components/ui";
import {
  dateOnly,
  dateTime,
  failureReasonLabel,
  OFFERING_STATUS,
  statusLabel,
} from "../labels";
import type { TabProps } from "./types";

const BAR_MAX = BigInt(100);

type Trend = NonNullable<
  ReturnType<typeof useSubscriptionTrends>["data"]
>["items"][number];

export default function OfferingTab({ project }: TabProps) {
  const offering = useOffering(project.offeringId);
  const allocation = useAllocation(project.offeringId);
  const trends = useSubscriptionTrends(project.offeringId);

  if (!project.offeringId) {
    return (
      <Card>
        <Empty title="공모가 아직 시작되지 않았어요">
          계약이 체결되고 증권이 생성되면 공모가 열려요.
        </Empty>
      </Card>
    );
  }
  return (
    <Loaded query={offering}>
      {(data) =>
        data ? (
          <>
            <Card
              title="공모·청약"
              badge={
                <Badge tone={statusLabel(OFFERING_STATUS, data.status).tone}>
                  {statusLabel(OFFERING_STATUS, data.status).label}
                </Badge>
              }
            >
              <Kv
                rows={[
                  ["좌당 발행가", formatWon(data.unitPrice)],
                  ["모집 좌수", formatQuantity(data.targetQuantity)],
                  ["청약 좌수", formatQuantity(data.subscribedQuantity)],
                  [
                    "달성률",
                    formatPercent(
                      ratioPercent(
                        data.subscribedQuantity,
                        data.targetQuantity,
                      ),
                    ),
                  ],
                  ["청약 참여", `${data.enrollmentCount}명`],
                  [
                    "청약 기간",
                    `${dateTime(data.opensAt)} ~ ${dateTime(data.closesAt)}`,
                  ],
                ]}
              />
              {data.status === "CANCELLED" && <NotEstablished />}
            </Card>
            <Loaded query={trends}>
              {(result) => <TrendCard items={result.items} />}
            </Loaded>
            <Loaded query={allocation}>
              {(result) =>
                result ? (
                  <Card title="배정 결과">
                    <Kv
                      rows={[
                        [
                          "결과",
                          statusLabel(OFFERING_STATUS, result.status).label,
                        ],
                        ["배정 좌수", formatQuantity(result.allocatedTotal)],
                        [
                          "납입 확인 좌수",
                          formatQuantity(result.validPaidQuantity),
                        ],
                        [
                          "미성립 사유",
                          failureReasonLabel(result.failureReason),
                        ],
                      ]}
                    />
                    {result.failureReason != null &&
                      data.status !== "CANCELLED" && <NotEstablished />}
                  </Card>
                ) : null
              }
            </Loaded>
          </>
        ) : (
          <Card>
            <Empty title="공모 정보를 찾을 수 없어요" />
          </Card>
        )
      }
    </Loaded>
  );
}

function NotEstablished() {
  return (
    <Callout tone="red">
      <b>공모가 성립하지 않았어요.</b> 청약 증거금은 투자자에게 전액 환불되고
      증권은 발행되지 않아요.
    </Callout>
  );
}

// 누적값이라 마지막 칸이 가장 크다. 막대 길이는 마지막 칸 대비 비율(버림)이다.
function TrendCard({ items }: { items: Trend[] }) {
  const last = items.at(-1)?.cumulativeQuantity;
  return (
    <Card title="청약 추이">
      {items.length ? (
        <table className="pg-table">
          <thead>
            <tr>
              <th>날짜</th>
              <th>누적 청약</th>
              <th className="num">누적 좌수</th>
              <th className="num">누적 금액</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => {
              const ratio = ratioPercent(item.cumulativeQuantity, last);
              const width = ratio !== undefined && ratio <= BAR_MAX ? ratio : 0;
              return (
                <tr key={item.bucketAt}>
                  <td>{dateOnly(item.bucketAt)}</td>
                  <td style={{ width: "40%" }}>
                    <div
                      aria-hidden="true"
                      style={{
                        width: `${width.toString()}%`,
                        height: 8,
                        borderRadius: 4,
                        background: "var(--blue)",
                      }}
                    />
                  </td>
                  <td className="num">
                    {formatQuantity(item.cumulativeQuantity)}
                  </td>
                  <td className="num">{formatWon(item.cumulativeAmount)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : (
        <Empty title="공개할 청약 추이가 아직 없어요">
          투자자 보호를 위해 참여자가 5명 이상 모인 날부터 날짜별로 보여 줘요.
        </Empty>
      )}
    </Card>
  );
}
