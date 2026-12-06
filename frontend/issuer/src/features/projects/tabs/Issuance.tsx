import { formatQuantity, formatWon } from "@/shared/lib/money";
import { useFundingSettlement, useIssuance } from "../api";
import { Badge, Card, Empty, Kv, Loaded } from "../components/ui";
import {
  dateTime,
  FUNDING_STATUS,
  ISSUANCE_STATUS,
  statusLabel,
} from "../labels";
import type { TabProps } from "./types";

export default function IssuanceTab({ project }: TabProps) {
  const issuance = useIssuance(project.securityId);
  const funding = useFundingSettlement(project.securityId);

  if (!project.securityId) {
    return (
      <Card>
        <Empty title="아직 발행 전이에요">
          공모가 성립하고 납입이 확정되면 증권이 발행돼요.
        </Empty>
      </Card>
    );
  }
  return (
    <>
      <Loaded query={issuance}>
        {(data) => (
          <Card
            title="증권 발행 결과"
            badge={
              data ? (
                <Badge
                  tone={statusLabel(ISSUANCE_STATUS, data.issuanceStatus).tone}
                >
                  {statusLabel(ISSUANCE_STATUS, data.issuanceStatus).label}
                </Badge>
              ) : undefined
            }
          >
            {data ? (
              <Kv
                rows={[
                  ["발행 좌수", formatQuantity(data.issuedQuantity)],
                  ["대사 일시", dateTime(data.reconciledAt)],
                ]}
              />
            ) : (
              <Empty title="발행 결과가 아직 없어요" />
            )}
          </Card>
        )}
      </Loaded>
      <Loaded query={funding}>
        {(data) => (
          <Card
            title="조달금 정산"
            badge={
              data ? (
                <Badge tone={statusLabel(FUNDING_STATUS, data.status).tone}>
                  {statusLabel(FUNDING_STATUS, data.status).label}
                </Badge>
              ) : undefined
            }
          >
            {data ? (
              <Kv
                rows={[
                  ["조달금액", formatWon(data.raisedAmount)],
                  ["발행 수수료", formatWon(data.feeAmount)],
                  ["지급 예정액", formatWon(data.payableAmount)],
                  ["지급액", formatWon(data.paidAmount)],
                ]}
              />
            ) : (
              <Empty title="정산 내역이 아직 없어요" />
            )}
          </Card>
        )}
      </Loaded>
    </>
  );
}
