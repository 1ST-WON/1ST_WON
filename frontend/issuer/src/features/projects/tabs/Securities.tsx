import { formatQuantity } from "@/shared/lib/money";
import {
  useCloseout,
  useIssuance,
  useRightsEvents,
  useSecurityOverview,
  useTradingSummary,
} from "../api";
import { Badge, Callout, Card, Empty, Kv, Loaded } from "../components/ui";
import {
  CLOSEOUT_STATUS,
  dateTime,
  EVENT_TYPE,
  SECURITY_STATUS,
  statusLabel,
} from "../labels";
import type { TabProps } from "./types";

function BeforeIssue() {
  return (
    <Card>
      <Empty title="아직 발행된 증권이 없어요">
        증권이 발행되면 이곳에서 확인할 수 있어요.
      </Empty>
    </Card>
  );
}

export function TradingTab({ project }: TabProps) {
  const overview = useSecurityOverview(project.securityId);
  const trading = useTradingSummary(project.securityId);
  const events = useRightsEvents(project.securityId);
  if (!project.securityId) return <BeforeIssue />;
  return (
    <>
      <Loaded query={overview}>
        {(data) =>
          data ? (
            <Card title="증권 현황">
              <div className="pg-metrics">
                <div>
                  <span>유통 좌수</span>
                  <b>{formatQuantity(data.outstandingQuantity)}</b>
                </div>
                <div>
                  <span>보유자 수</span>
                  <b>{data.holderCount}명</b>
                </div>
              </div>
            </Card>
          ) : (
            <BeforeIssue />
          )
        }
      </Loaded>
      <Loaded query={trading}>
        {(data) =>
          data ? (
            <Card title="거래 요약">
              <div className="pg-metrics">
                <div>
                  <span>거래 건수</span>
                  <b>{data.tradeCount}건</b>
                </div>
                <div>
                  <span>거래 좌수</span>
                  <b>{formatQuantity(data.tradedQuantity)}</b>
                </div>
                <div>
                  <span>확정 좌수</span>
                  <b>{formatQuantity(data.confirmedQuantity)}</b>
                </div>
              </div>
              <p className="pg-hint">
                개별 투자자 정보는 제공되지 않고 집계만 보여 줘요.
              </p>
            </Card>
          ) : null
        }
      </Loaded>
      <Loaded query={events}>
        {(data) => (
          <Card title="권리 변동 내역">
            {data.items.length ? (
              <table className="pg-table">
                <thead>
                  <tr>
                    <th>구분</th>
                    <th className="num">좌수</th>
                    <th>기록 일시</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((item) => (
                    <tr key={`${item.eventType}-${item.recordedAt}`}>
                      <td>{EVENT_TYPE[item.eventType] ?? item.eventType}</td>
                      <td className="num">
                        {formatQuantity(item.aggregateQuantity)}
                      </td>
                      <td>{dateTime(item.recordedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <Empty title="기록된 변동이 없어요" />
            )}
          </Card>
        )}
      </Loaded>
    </>
  );
}

export function CustodyTab({ project }: TabProps) {
  const overview = useSecurityOverview(project.securityId);
  const issuance = useIssuance(project.securityId);
  if (!project.securityId) return <BeforeIssue />;
  return (
    <Loaded query={overview}>
      {(data) =>
        data ? (
          <Card
            title="증권 관리 결과"
            badge={
              <Badge
                tone={statusLabel(SECURITY_STATUS, data.lifecycleStatus).tone}
              >
                {statusLabel(SECURITY_STATUS, data.lifecycleStatus).label}
              </Badge>
            }
          >
            <Loaded query={issuance}>
              {(issued) => (
                <Kv
                  rows={[
                    ["발행 좌수", formatQuantity(issued?.issuedQuantity)],
                    [
                      "현재 유통 좌수",
                      formatQuantity(data.outstandingQuantity),
                    ],
                    ["보유자 수", `${data.holderCount}명`],
                    ["최종 확인", dateTime(data.confirmedAt)],
                  ]}
                />
              )}
            </Loaded>
            <p className="pg-hint">
              증권사 계좌부와 발행 기록이 일치하는지 확인한 결과예요.
            </p>
          </Card>
        ) : (
          <BeforeIssue />
        )
      }
    </Loaded>
  );
}

export function ClosureTab({ project }: TabProps) {
  const closeout = useCloseout(project.securityId);
  if (!project.securityId) {
    return (
      <Card>
        <Empty title="아직 종료 단계가 아니에요">
          증권 발행이 끝난 뒤 실적 제출, 이익 분배, 종료 절차가 차례로 이어져요.
        </Empty>
      </Card>
    );
  }
  return (
    <Loaded query={closeout}>
      {(data) =>
        // Broker는 종료 절차가 없는 종목도 PENDING으로 돌려준다. 404와 같이 "시작 전"으로 본다.
        data && data.status !== "PENDING" ? (
          <Card
            title="사업 종료"
            badge={
              <Badge tone={statusLabel(CLOSEOUT_STATUS, data.status).tone}>
                {statusLabel(CLOSEOUT_STATUS, data.status).label}
              </Badge>
            }
          >
            <CloseoutNote status={data.status} />
            <Kv
              rows={[
                ["남은 좌수", formatQuantity(data.outstandingQuantity)],
                ["소멸 좌수", formatQuantity(data.extinguishedQuantity)],
                ["최종 대사", dateTime(data.reconciledAt)],
              ]}
            />
          </Card>
        ) : (
          <Card
            title="사업 종료"
            badge={<Badge>{CLOSEOUT_STATUS.PENDING.label}</Badge>}
          >
            <Empty title="종료 절차가 시작되지 않았어요">
              분배와 최종 정산이 끝나면 증권사가 종료 절차를 시작해요.
            </Empty>
          </Card>
        )
      }
    </Loaded>
  );
}

function CloseoutNote({ status }: { status: string }) {
  if (status === "COMPLETED")
    return (
      <Callout tone="ok">권리 소멸과 최종 대사까지 모두 끝났어요.</Callout>
    );
  if (status === "FAILED")
    return (
      <Callout tone="red">
        종료 처리에 실패했어요. 증권사가 원인을 확인하고 있어요.
      </Callout>
    );
  if (status === "BLOCKED")
    return (
      <Callout tone="warn">
        미확정 거래나 미지급 건이 남아 종료가 보류됐어요. 정리되면 이어서
        진행돼요.
      </Callout>
    );
  return (
    <Callout>
      종료 절차를 진행하고 있어요. 미확정 거래와 미지급 건이 정리되면 종료돼요.
    </Callout>
  );
}
