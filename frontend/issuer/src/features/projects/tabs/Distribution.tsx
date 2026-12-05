import { useState } from "react";
import { formatWon } from "@/shared/lib/money";
import { useDistributions } from "../api";
import {
  ISSUER_ACTIONS_ENABLED,
  useRequestPayment,
  useSubmitReport,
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
import { dateTime, DISTRIBUTION_STATUS } from "../labels";
import type { TabProps } from "./types";

const WON = /^\d{1,19}$/;
const PERCENT = /^(100|[1-9]?\d)$/;

function BeforeIssue() {
  return (
    <Card>
      <Empty title="아직 발행 전이에요">
        증권이 발행된 뒤 실적 제출과 이익 분배가 진행돼요.
      </Empty>
    </Card>
  );
}

function ReportForm() {
  const submit = useSubmitReport();
  const [values, setValues] = useState({
    actualRevenue: "",
    actualCost: "",
    progress: "",
  });
  const [problem, setProblem] = useState<string | null>(null);

  const send = () => {
    if (!WON.test(values.actualRevenue) || !WON.test(values.actualCost)) {
      return setProblem("매출과 비용은 숫자만 입력해 주세요.");
    }
    if (!PERCENT.test(values.progress))
      return setProblem("진행률은 0~100 사이 정수로 입력해 주세요.");
    setProblem(null);
    submit.mutate(values);
  };
  const field = (key: keyof typeof values, label: string, suffix: string) => (
    <div className="pg-field">
      <label htmlFor={key}>{label}</label>
      <div className="pg-suffix">
        <input
          id={key}
          className="pg-input"
          inputMode="numeric"
          autoComplete="off"
          value={values[key]}
          onChange={(e) =>
            setValues({ ...values, [key]: e.target.value.replace(/\D/g, "") })
          }
        />
        <span>{suffix}</span>
      </div>
    </div>
  );

  return (
    <Card title="실적 제출">
      {ISSUER_ACTIONS_ENABLED ? (
        <>
          <div className="pg-form-grid">
            {field("actualRevenue", "실제 매출", "원")}
            {field("actualCost", "실제 비용", "원")}
            {field("progress", "사업 진행률", "%")}
          </div>
          {problem && (
            <p role="alert" className="pg-err">
              {problem}
            </p>
          )}
          {submit.isError && <ErrorNote error={submit.error} />}
          {submit.isSuccess && (
            <Callout tone="ok">
              실적을 제출했어요. 증권사 검토를 기다려 주세요.
            </Callout>
          )}
          <div className="pg-right">
            <button
              className="pg-btn primary"
              type="button"
              disabled={submit.isPending || submit.isSuccess}
              onClick={send}
            >
              {submit.isPending ? "제출 중…" : "실적 제출"}
            </button>
          </div>
        </>
      ) : (
        <Callout tone="warn">
          실적 제출 API는 명세에서 회차·증권 ID가 정수로 정의돼 있어 증권
          ID(UUID)와 맞지 않아요. 명세가 정리되면 연결돼요.
        </Callout>
      )}
    </Card>
  );
}

export function DistributionTab({ project }: TabProps) {
  const distributions = useDistributions(project.securityId);
  if (!project.securityId) return <BeforeIssue />;
  return (
    <>
      <ReportForm />
      <Loaded query={distributions}>
        {(data) => (
          <Card title="분배 회차">
            {data.items.length ? (
              <RoundTable items={data.items} />
            ) : (
              <Empty title="확정된 분배 회차가 없어요">
                실적이 확정되면 이곳에 표시돼요.
              </Empty>
            )}
          </Card>
        )}
      </Loaded>
    </>
  );
}

type Round = NonNullable<
  ReturnType<typeof useDistributions>["data"]
>["items"][number];

function RoundTable({ items }: { items: Round[] }) {
  return (
    <table className="pg-table">
      <thead>
        <tr>
          <th>기준일</th>
          <th>상태</th>
          <th className="num">분배 예정액</th>
          <th className="num">지급액</th>
        </tr>
      </thead>
      <tbody>
        {items.map((item) => {
          const status = DISTRIBUTION_STATUS[item.status];
          return (
            <tr key={item.roundId}>
              <td>{dateTime(item.recordAt).slice(0, 10)}</td>
              <td>
                <Badge tone={status?.tone}>
                  {status?.label ?? item.status}
                </Badge>
              </td>
              <td className="num">{formatWon(item.totalPayableAmount)}</td>
              <td className="num">{formatWon(item.paidAmount)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export function ProfitTab({ project }: TabProps) {
  const distributions = useDistributions(project.securityId);
  if (!project.securityId) return <BeforeIssue />;
  return (
    <Loaded query={distributions}>
      {(data) => {
        const round = data.items[0];
        if (!round) {
          return (
            <Card>
              <Empty title="사업 실적 확정을 기다리고 있어요">
                확정 전 매출과 손익으로 분배금을 산정하지 않아요. 증권사가 실적
                검토를 마친 뒤 안내해요.
              </Empty>
            </Card>
          );
        }
        return (
          <Card
            title="이익 분배"
            badge={
              <Badge tone={DISTRIBUTION_STATUS[round.status]?.tone}>
                {DISTRIBUTION_STATUS[round.status]?.label ?? round.status}
              </Badge>
            }
          >
            <Kv
              rows={[
                ["기준일", dateTime(round.recordAt).slice(0, 10)],
                ["투자자 분배 예정액", formatWon(round.totalPayableAmount)],
              ]}
            />
            <p className="pg-hint">개별 권리자 정보는 제공되지 않아요.</p>
          </Card>
        );
      }}
    </Loaded>
  );
}

export function PayoutTab({ project }: TabProps) {
  const distributions = useDistributions(project.securityId);
  const pay = useRequestPayment();
  if (!project.securityId) return <BeforeIssue />;
  return (
    <Loaded query={distributions}>
      {(data) => {
        const round = data.items[0];
        if (!round) {
          return (
            <Card>
              <Empty title="분배금 확정을 기다리고 있어요">
                이익 분배가 확정되면 지급을 요청할 수 있어요.
              </Empty>
            </Card>
          );
        }
        const canRequest =
          round.status === "CONFIRMED" && ISSUER_ACTIONS_ENABLED;
        return (
          <Card
            title="지급 결과"
            badge={
              <Badge tone={DISTRIBUTION_STATUS[round.status]?.tone}>
                {DISTRIBUTION_STATUS[round.status]?.label ?? round.status}
              </Badge>
            }
          >
            <Kv
              rows={[
                ["분배 예정액", formatWon(round.totalPayableAmount)],
                ["실제 지급액", formatWon(round.paidAmount)],
                ["지급 요청", round.payoutRequestId ? "접수 완료" : "요청 전"],
              ]}
            />
            {round.status === "CONFIRMED" && !ISSUER_ACTIONS_ENABLED && (
              <Callout tone="warn">
                지급 요청 API는 명세에서 회차 ID가 정수로 정의돼 있어 회차
                ID(UUID)와 맞지 않아요. 명세가 정리되면 연결돼요.
              </Callout>
            )}
            {canRequest && (
              <div className="pg-right">
                <button
                  className="pg-btn primary"
                  type="button"
                  disabled={pay.isPending}
                  onClick={() => pay.mutate()}
                >
                  {pay.isPending ? "요청 중…" : "지급 요청"}
                </button>
              </div>
            )}
            {pay.isError && <ErrorNote error={pay.error} />}
          </Card>
        );
      }}
    </Loaded>
  );
}
