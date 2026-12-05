import { formatQuantity, formatWon, rateToPercent } from "@/shared/lib/money";
import { useOffering } from "../api";
import {
  ISSUER_ACTIONS_ENABLED,
  useApplyIssuance,
  useConsentContract,
} from "../actions";
import {
  Badge,
  Callout,
  Card,
  Empty,
  ErrorNote,
  Kv,
  Loaded,
} from "../components/ui";
import { dateTime } from "../labels";
import type { TabProps } from "./types";

export default function ContractTab({ project }: TabProps) {
  const offering = useOffering(project.offeringId);
  const apply = useApplyIssuance();
  const consent = useConsentContract();
  const approved = project.status === "APPROVED";

  if (project.offeringId) {
    return (
      <Loaded query={offering}>
        {(data) => (
          <Card
            title="발행 신청·계약"
            badge={<Badge tone="ok">계약 체결</Badge>}
          >
            <Callout tone="ok">
              발행 신청이 승인되고 투자계약이 체결되었어요.
            </Callout>
            {data && (
              <Kv
                rows={[
                  ["좌당 발행가", formatWon(data.unitPrice)],
                  ["모집 좌수", formatQuantity(data.targetQuantity)],
                  [
                    "청약 기간",
                    `${dateTime(data.opensAt)} ~ ${dateTime(data.closesAt)}`,
                  ],
                ]}
              />
            )}
          </Card>
        )}
      </Loaded>
    );
  }

  if (!approved) {
    return (
      <Card>
        <Empty title="아직 발행 신청 단계가 아니에요">
          사업 심사가 승인되면 발행을 신청할 수 있어요.
        </Empty>
      </Card>
    );
  }

  return (
    <>
      {!ISSUER_ACTIONS_ENABLED && (
        <Callout tone="warn">
          발행 신청과 계약 동의 API는 명세에서 경로 ID가 정수로 정의돼 있어 사업
          ID(UUID)와 맞지 않아요. 명세가 정리되면 연결돼요.
        </Callout>
      )}
      <Card title="1. 발행 신청">
        <p className="pg-muted">심사에서 승인된 사업의 증권 발행을 신청해요.</p>
        <div className="pg-right">
          <button
            className="pg-btn primary"
            type="button"
            disabled={
              !ISSUER_ACTIONS_ENABLED || apply.isPending || apply.isSuccess
            }
            onClick={() => apply.mutate()}
          >
            {apply.isSuccess
              ? "신청 완료"
              : apply.isPending
                ? "신청 중…"
                : "발행 신청"}
          </button>
        </div>
        {apply.isError && <ErrorNote error={apply.error} />}
      </Card>
      <Card title="2. 투자계약 동의">
        <p className="pg-muted">
          증권사가 제시한 투자계약안을 확인하고 동의해요. 동의하면 증권이
          생성되고 공모가 시작돼요.
        </p>
        <div className="pg-right">
          <button
            className="pg-btn primary"
            type="button"
            disabled={
              !ISSUER_ACTIONS_ENABLED || !apply.isSuccess || consent.isPending
            }
            onClick={() => consent.mutate()}
          >
            {consent.isPending ? "처리 중…" : "계약에 동의"}
          </button>
        </div>
        {consent.isError && <ErrorNote error={consent.error} />}
        <p className="pg-hint">
          희망 이익 배분율 {rateToPercent("0.4")} 기준의 계약안이 제시돼요.
        </p>
      </Card>
    </>
  );
}
