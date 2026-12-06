import { formatQuantity, formatWon } from "@/shared/lib/money";
import { useAllocation, useOffering } from "../api";
import { Badge, Card, Empty, Kv, Loaded } from "../components/ui";
import {
  dateTime,
  failureReasonLabel,
  OFFERING_STATUS,
  statusLabel,
} from "../labels";
import type { TabProps } from "./types";

export default function OfferingTab({ project }: TabProps) {
  const offering = useOffering(project.offeringId);
  const allocation = useAllocation(project.offeringId);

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
                  ["청약 참여", `${data.enrollmentCount}명`],
                  [
                    "청약 기간",
                    `${dateTime(data.opensAt)} ~ ${dateTime(data.closesAt)}`,
                  ],
                ]}
              />
            </Card>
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
