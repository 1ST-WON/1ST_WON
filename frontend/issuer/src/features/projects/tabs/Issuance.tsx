import { formatQuantity, formatWon } from "@/shared/lib/money";
import { useFundingSettlement, useIssuance } from "../api";
import { Badge, Callout, Card, Empty, Kv, Loaded } from "../components/ui";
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
              <>
                <IssuanceNote status={data.issuanceStatus} />
                <Kv
                  rows={[
                    ["발행 좌수", formatQuantity(data.issuedQuantity)],
                    [
                      "대사 일시",
                      data.reconciledAt
                        ? dateTime(data.reconciledAt)
                        : "대사 전",
                    ],
                  ]}
                />
              </>
            ) : (
              <Empty title="발행 결과가 아직 없어요" />
            )}
            <p className="pg-hint">
              분산원장에 기록된 발행 수량과 증권사 고객계좌부 수량을 대사해
              일치해야 발행이 확정돼요.
            </p>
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
              <>
                <FundingNote status={data.status} />
                <Kv
                  rows={[
                    ["조달금액", formatWon(data.raisedAmount)],
                    ["발행 수수료", formatWon(data.feeAmount)],
                    ["지급 예정액", formatWon(data.payableAmount)],
                    ["지급액", formatWon(data.paidAmount)],
                  ]}
                />
              </>
            ) : (
              <Empty title="정산 내역이 아직 없어요" />
            )}
          </Card>
        )}
      </Loaded>
    </>
  );
}

function IssuanceNote({ status }: { status: string }) {
  if (status === "FAILED")
    return (
      <Callout tone="red">
        발행 처리에 실패했어요. 증권사가 원인을 확인한 뒤 다시 처리해요.
      </Callout>
    );
  if (status === "ON_HOLD")
    return (
      <Callout tone="warn">
        발행이 보류되었어요. 증권사가 확인을 마치면 이어서 진행돼요.
      </Callout>
    );
  if (status === "PROCESSING" || status === "RECONCILING")
    return (
      <Callout>
        발행을 처리하고 있어요. 대사까지 일치해야 발행이 확정돼요.
      </Callout>
    );
  return null;
}

function FundingNote({ status }: { status: string }) {
  if (status === "FAILED")
    return (
      <Callout tone="red">
        조달금 지급에 실패했어요. 증권사가 계좌 정보 등 원인을 확인한 뒤 다시
        지급해요.
      </Callout>
    );
  if (status === "PROCESSING")
    return (
      <Callout>
        조달금을 지급하고 있어요. 지급이 끝나면 지급액과 상태에 반영돼요.
      </Callout>
    );
  return null;
}
