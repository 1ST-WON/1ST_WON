import { useMtsRead } from "@/shared/api/useMtsRead";
import {
  ReadPages,
  ReadState,
  useReadPage,
} from "@/shared/components/ReadState";
import { formatInteger, formatWon } from "@/shared/lib/money";
import { getExecution, listExecutions } from "../api/executions";
import type { InvestorExecution } from "../api/executions";
import { useTokenList } from "../hooks/useTokenList";

const date = new Intl.DateTimeFormat("ko-KR", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Seoul",
});

const cashLabels: Record<InvestorExecution["cashStatus"], string> = {
  PENDING: "결제 대기",
  RESERVED: "결제 금액 예약",
  SETTLED: "결제 완료",
  FAILED: "결제 실패",
  RELEASED: "예약 해제",
};
const rightsLabels: Record<InvestorExecution["rightsTransferStatus"], string> =
  {
    PENDING: "이전 대기",
    SUBMITTED: "이전 요청",
    MINED: "블록 포함",
    FINALIZED: "이전 확정",
    REVERTED: "이전 실패",
    UNKNOWN: "확인 중",
  };
const ledgerLabels: Record<InvestorExecution["ledgerStatus"], string> = {
  PENDING: "반영 대기",
  APPLYING: "반영 중",
  APPLIED: "반영 완료",
  FAILED: "반영 실패",
  MISMATCH: "잔고 불일치",
};

export function ExecutionList({
  onSelect,
}: {
  onSelect: (id: string) => void;
}) {
  const { navigate } = useTokenList();
  const { page, setPage } = useReadPage("executionPage");
  const query = useMtsRead(["executions", page], (token, signal) =>
    listExecutions(token, page, signal),
  );

  if (!query.data || query.isError) {
    return (
      <ReadState
        pending={query.isPending}
        error={query.error}
        onLogin={() => navigate("auth")}
        onRetry={() => void query.refetch()}
        missing="체결 내역을 찾을 수 없어요."
      />
    );
  }

  return (
    <>
      {query.data.items.length ? (
        <ul className="order-list">
          {query.data.items.map((execution) => (
            <li key={execution.tradeId}>
              <button
                className="asset-row order-row"
                onClick={() => onSelect(execution.tradeId)}
              >
                <span className="order-main">
                  <strong>체결 {execution.tradeId}</strong>
                  <small>{date.format(new Date(execution.executedAt))}</small>
                </span>
                <span className="order-state">
                  <b>{cashLabels[execution.cashStatus]}</b>
                  <small>
                    {formatInteger(BigInt(execution.quantity))}토큰 ·{" "}
                    {formatWon(BigInt(execution.price))}
                  </small>
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="asset-empty">아직 체결 내역이 없어요.</p>
      )}
      <ReadPages {...query.data} setPage={setPage} />
    </>
  );
}

export function ExecutionDetail({
  id,
  onBack,
}: {
  id: string;
  onBack: () => void;
}) {
  const { navigate } = useTokenList();
  const query = useMtsRead(["execution", id], (token, signal) =>
    getExecution(token, id, signal),
  );
  const execution = query.data;

  return (
    <main className="asset-page order-page" aria-label="체결 상세">
      <div className="asset-head order-head">
        <h1>체결 상세</h1>
        <button className="asset-link" onClick={onBack}>
          체결 내역
        </button>
      </div>
      {execution && !query.isError ? (
        <dl className="asset-sum">
          <div>
            <dt>체결 번호</dt>
            <dd>{execution.tradeId}</dd>
          </div>
          <div>
            <dt>체결 시각</dt>
            <dd>{date.format(new Date(execution.executedAt))}</dd>
          </div>
          <div>
            <dt>체결 수량</dt>
            <dd>{formatInteger(BigInt(execution.quantity))}토큰</dd>
          </div>
          <div>
            <dt>1토큰당 체결가</dt>
            <dd>{formatWon(BigInt(execution.price))}</dd>
          </div>
          <div>
            <dt>원화 결제</dt>
            <dd>{cashLabels[execution.cashStatus]}</dd>
          </div>
          <div>
            <dt>권리 이전</dt>
            <dd>{rightsLabels[execution.rightsTransferStatus]}</dd>
          </div>
          <div>
            <dt>계좌부 반영</dt>
            <dd>{ledgerLabels[execution.ledgerStatus]}</dd>
          </div>
        </dl>
      ) : (
        <ReadState
          pending={query.isPending}
          error={query.error}
          onLogin={() => navigate("auth")}
          onRetry={() => void query.refetch()}
          missing="체결 내역을 찾을 수 없어요."
        />
      )}
    </main>
  );
}
