import { useState } from "react";
import {
  isSameIssuerSession,
  type IssuerSessionContext,
} from "@/shared/api/sessionGuard";
import { formatWon } from "@/shared/lib/money";
import {
  fetchDistributions,
  fetchPerformanceReports,
  useDistributions,
  usePerformanceReports,
  useUploadedDocs,
} from "../api";
import {
  BUSINESS_RULE,
  VERSION_CONFLICT,
  errorCode,
  useRequestPayment,
  useSubmitReport,
} from "../actions";
import { DocUpload } from "../components/DocUpload";
import {
  Badge,
  Callout,
  Card,
  Empty,
  ErrorNote,
  Kv,
  Loaded,
  Stepper,
} from "../components/ui";
import {
  DOC_TYPES,
  REPORT_STATUS,
  dateTime,
  roundDisplay,
  statusLabel,
} from "../labels";
import type { DocType } from "../labels";
import { useSettle } from "../settle";
import type { TabProps } from "./types";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_SUMMARY = 2000;
// 분배 회차는 실적이 확정된 뒤에만 생기므로 회차가 있으면 실적 확정은 끝난 것이다.
const PROFIT_STEPS = ["실적 확정", "분배금 지급"] as const;
const REPORT_UPLOAD_HINT =
  "PDF·JPG·PNG · 10MB 이하 · 올린 증빙은 아래에서 고를 수 있어요.";

function BeforeIssue() {
  return (
    <Card>
      <Empty title="아직 발행 전이에요">
        증권이 발행된 뒤 실적 제출과 이익 분배가 진행돼요.
      </Empty>
    </Card>
  );
}

function ReportForm({ projectId }: { projectId: string }) {
  const submit = useSubmitReport(projectId);
  const reports = usePerformanceReports(projectId);
  const settle = useSettle();
  const [sentReportId, setSentReportId] = useState<string | null>(null);
  const watchReport = (reportId: string) =>
    settle.start(
      async () =>
        (await fetchPerformanceReports(projectId)).items.some(
          (item) => item.reportId === reportId,
        ),
      () => void reports.refetch(),
    );
  const { docs, add } = useUploadedDocs(projectId);
  const [periodStart, setPeriodStart] = useState("");
  const [periodEnd, setPeriodEnd] = useState("");
  const [summary, setSummary] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [asking, setAsking] = useState(false);

  const toggle = (documentId: string) =>
    setSelected((prev) =>
      prev.includes(documentId)
        ? prev.filter((id) => id !== documentId)
        : [...prev, documentId],
    );

  const validate = () => {
    const text = summary.trim();
    if (!DATE.test(periodStart) || !DATE.test(periodEnd))
      return setProblem("보고 기간을 입력해 주세요.");
    if (periodEnd < periodStart)
      return setProblem("종료일은 시작일 이후여야 해요.");
    if (!text) return setProblem("실적 요약을 입력해 주세요.");
    if (text.length > MAX_SUMMARY)
      return setProblem(`실적 요약은 ${MAX_SUMMARY}자 이하로 입력해 주세요.`);
    if (!selected.length) return setProblem("증빙을 1개 이상 선택해 주세요.");
    setProblem(null);
    setAsking(true);
  };

  const send = () => {
    setAsking(false);
    submit.mutate(
      {
        periodStart,
        periodEnd,
        summary: summary.trim(),
        documentIds: selected,
      },
      {
        onSuccess: (
          data,
          _input,
          started: IssuerSessionContext | undefined,
        ) => {
          if (!isSameIssuerSession(started)) return;
          setPeriodStart("");
          setPeriodEnd("");
          setSummary("");
          setSelected([]);
          setConfirmed(false);
          setSentReportId(data.reportId);
          watchReport(data.reportId);
        },
      },
    );
  };

  return (
    <Card title="실적 제출">
      <div className="pg-form-grid">
        <div className="pg-field">
          <label htmlFor="periodStart">보고 시작일</label>
          <input
            id="periodStart"
            className="pg-input"
            type="date"
            value={periodStart}
            onChange={(e) => setPeriodStart(e.target.value)}
          />
        </div>
        <div className="pg-field">
          <label htmlFor="periodEnd">보고 종료일</label>
          <input
            id="periodEnd"
            className="pg-input"
            type="date"
            value={periodEnd}
            onChange={(e) => setPeriodEnd(e.target.value)}
          />
        </div>
      </div>
      <div className="pg-field">
        <label htmlFor="summary">실적 요약</label>
        <textarea
          id="summary"
          className="pg-input"
          rows={4}
          value={summary}
          onChange={(e) => setSummary(e.target.value)}
        />
      </div>
      <div className="pg-field">
        <span>증빙 선택</span>
        {docs.length ? (
          docs.map((doc) => (
            <label key={doc.documentId} className="pg-row">
              <input
                type="checkbox"
                checked={selected.includes(doc.documentId)}
                onChange={() => toggle(doc.documentId)}
              />
              {DOC_TYPES[doc.documentType as DocType] ?? doc.documentType} ·{" "}
              {doc.fileName}
            </label>
          ))
        ) : (
          <p className="pg-hint">
            이 화면에서 올린 증빙이 없어요. 아래에서 파일을 올려 주세요.
          </p>
        )}
        <DocUpload
          projectId={projectId}
          defaultType="OTHER"
          hint={REPORT_UPLOAD_HINT}
          onUploaded={(doc) => {
            add(doc);
            setSelected((prev) => [...prev, doc.documentId]);
          }}
        />
      </div>
      {problem && (
        <p role="alert" className="pg-err">
          {problem}
        </p>
      )}
      {submit.isError && <ErrorNote error={submit.error} />}
      {sentReportId && settle.waiting && (
        <Callout>
          실적 제출을 접수했어요. 증권사 반영을 확인하고 있어요.
        </Callout>
      )}
      {sentReportId && settle.gaveUp && (
        <Callout>
          실적 제출을 접수했어요. 아직 반영을 확인하지 못했어요.{" "}
          <button
            className="pg-btn"
            type="button"
            onClick={() => watchReport(sentReportId)}
          >
            다시 확인
          </button>
        </Callout>
      )}
      <label className="pg-check">
        <input
          type="checkbox"
          checked={confirmed}
          onChange={(e) => setConfirmed(e.target.checked)}
        />
        입력한 실적과 증빙이 사실과 같음을 확인했어요. 제출한 실적은 수정할 수
        없어요.
      </label>
      {asking && (
        <div role="dialog" aria-label="실적 제출 확인" className="pg-callout">
          <p>
            {periodStart} ~ {periodEnd} 실적을 증빙 {selected.length}개와 함께
            제출할까요? 제출하면 증권사 검토가 시작되고 되돌릴 수 없어요.
          </p>
          <div className="pg-right">
            <button
              className="pg-btn"
              type="button"
              onClick={() => setAsking(false)}
            >
              취소
            </button>
            <button className="pg-btn primary" type="button" onClick={send}>
              제출하기
            </button>
          </div>
        </div>
      )}
      <div className="pg-right">
        <button
          className="pg-btn primary"
          type="button"
          disabled={!confirmed || asking || submit.isPending}
          onClick={validate}
        >
          {submit.isPending ? "제출 중…" : "실적 제출"}
        </button>
      </div>
    </Card>
  );
}

function ReportList({ projectId }: { projectId: string }) {
  const reports = usePerformanceReports(projectId);
  return (
    <Loaded query={reports}>
      {(data) => (
        <Card title="제출한 실적">
          {data.items.length ? (
            <table className="pg-table">
              <thead>
                <tr>
                  <th>검토 상태</th>
                  <th>사유</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((item) => {
                  const status = statusLabel(REPORT_STATUS, item.reviewStatus);
                  return (
                    <tr key={item.reportId}>
                      <td>
                        <Badge tone={status.tone}>{status.label}</Badge>
                      </td>
                      <td>{item.reason ?? "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <Empty title="제출한 실적이 없어요">
              실적을 제출하면 증권사 검토 상태가 이곳에 표시돼요.
            </Empty>
          )}
        </Card>
      )}
    </Loaded>
  );
}

export function DistributionTab({ projectId, project }: TabProps) {
  const distributions = useDistributions(project.securityId);
  if (!project.securityId) return <BeforeIssue />;
  return (
    <>
      <ReportForm projectId={projectId} />
      <ReportList projectId={projectId} />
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
          const status = roundDisplay(item);
          return (
            <tr key={item.roundId}>
              <td>{dateTime(item.recordAt).slice(0, 10)}</td>
              <td>
                <Badge tone={status.tone}>{status.label}</Badge>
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
              <Badge tone={roundDisplay(round).tone}>
                {roundDisplay(round).label}
              </Badge>
            }
          >
            <Stepper
              names={PROFIT_STEPS}
              done={[true, round.status === "COMPLETED"]}
            />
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

type SentPayout = { roundId: string; payoutRequestId: string; version: number };

export function PayoutTab({ project }: TabProps) {
  const distributions = useDistributions(project.securityId);
  const pay = useRequestPayment();
  const settle = useSettle();
  const [sent, setSent] = useState<SentPayout | null>(null);
  const [funded, setFunded] = useState(false);
  const securityId = project.securityId;
  if (!securityId) return <BeforeIssue />;
  // 목록 맨 위 회차가 아니라 요청한 회차에 그 요청 ID가 보일 때만 반영된 것으로 본다.
  const watchPayout = (target: SentPayout) =>
    settle.start(
      async () =>
        (await fetchDistributions(securityId)).items.some(
          (item) =>
            item.roundId === target.roundId &&
            item.payoutRequestId === target.payoutRequestId,
        ),
      () => void distributions.refetch(),
    );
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
        const display = roundDisplay(round);
        const beforeRequest =
          round.status === "CONFIRMED" && !round.payoutRequestId;
        const mine =
          sent !== null &&
          sent.roundId === round.roundId &&
          round.payoutRequestId !== sent.payoutRequestId;
        const changed =
          mine && !round.payoutRequestId && round.version !== sent.version;
        const checking = mine && !changed;
        const canRequest = beforeRequest && !checking;
        const conflict = errorCode(pay.error);
        const versionChanged = changed || conflict === VERSION_CONFLICT;
        const request = () => {
          setSent(null);
          pay.mutate(
            { roundId: round.roundId, expectedVersion: round.version },
            {
              onSuccess: (data, _input, started) => {
                if (!isSameIssuerSession(started)) return;
                const target = {
                  roundId: data.roundId,
                  payoutRequestId: data.payoutRequestId,
                  version: round.version,
                };
                setSent(target);
                setFunded(false);
                watchPayout(target);
              },
              onError: (error, _input, started) => {
                if (!isSameIssuerSession(started)) return;
                const code = errorCode(error);
                if (code === VERSION_CONFLICT || code === BUSINESS_RULE)
                  void distributions.refetch();
              },
            },
          );
        };
        const requestLabel = round.payoutRequestId
          ? "접수됨"
          : checking
            ? "접수됨 · 반영 확인 중"
            : "요청 전";
        return (
          <Card
            title="지급 결과"
            badge={<Badge tone={display.tone}>{display.label}</Badge>}
          >
            <Kv
              rows={[
                ["분배 예정액", formatWon(round.totalPayableAmount)],
                ["실제 지급액", formatWon(round.paidAmount)],
                ["지급 요청", requestLabel],
              ]}
            />
            {versionChanged && (
              <Callout tone="warn">
                회차 정보가 변경되었습니다. 최신 내용을 확인해 주세요.
              </Callout>
            )}
            {checking && (
              <Callout>
                지급 요청을 접수했어요.{" "}
                {settle.waiting ? (
                  "증권사 반영을 확인하고 있어요."
                ) : (
                  <>
                    아직 반영을 확인하지 못했어요.{" "}
                    <button
                      className="pg-btn"
                      type="button"
                      onClick={() => sent && watchPayout(sent)}
                    >
                      다시 확인
                    </button>
                  </>
                )}
              </Callout>
            )}
            {round.status === "ON_HOLD" && (
              <Callout tone="warn">
                <b>지급이 보류되었어요.</b> 증권사가 원인을 확인하고 있어요.
                다시 요청하지 않아도 확인이 끝나면 증권사가 이어서 처리해요.
              </Callout>
            )}
            {canRequest && (
              <>
                <label className="pg-check">
                  <input
                    type="checkbox"
                    checked={funded}
                    onChange={(e) => setFunded(e.target.checked)}
                  />
                  분배 예정액 {formatWon(round.totalPayableAmount)}을 지급할
                  재원을 확보했어요. 지급을 요청하면 취소할 수 없어요.
                </label>
                <div className="pg-right">
                  <button
                    className="pg-btn primary"
                    type="button"
                    disabled={!funded || pay.isPending}
                    onClick={request}
                  >
                    {pay.isPending ? "요청 중…" : "지급 요청"}
                  </button>
                </div>
              </>
            )}
            {conflict === BUSINESS_RULE && (
              <Callout tone="warn">
                이미 접수된 지급 요청이에요. 최신 상태를 불러왔어요.
              </Callout>
            )}
            {pay.isError && !versionChanged && conflict !== BUSINESS_RULE && (
              <ErrorNote error={pay.error} />
            )}
          </Card>
        );
      }}
    </Loaded>
  );
}
