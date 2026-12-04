import { asyncView } from "@/shared/ui/asyncView";
import type { ReactNode } from "react";
import { formatKstDate } from "@/shared/lib/datetime";
import { formatWon } from "@/shared/lib/money";
import { Card } from "@/shared/ui/Card";
import { currentUser } from "@/features/portal/data";
import { checklistProgress } from "../checklist";
import { eokWonLabel, fundUsePlanOf, projectPeriodOf } from "../metrics";
import type { DetailTab } from "../query";
import { approvalConditions } from "../store";
import { OPEN_STATUSES } from "../stage";
import type { Application } from "../types";
import { ChecklistForm } from "./ChecklistForm";
import { DocumentReview } from "./DocumentReview";
import { HistoryTimeline } from "./HistoryTimeline";
import { IpValuationDecision } from "./IpValuationDecision";
import { ValuationResult } from "./ValuationResult";
import { RequestValuationPanel } from "./RequestValuationPanel";
import { ReviewDetailShell } from "./ReviewDetailShell";
import { StatusBadge } from "./StatusBadge";

const APPROVER_ROLE = "심사 책임자";

const FUND_USE_COLORS = [
  "bg-accent",
  "bg-[#5b9bf0]",
  "bg-[#7c5cd6]",
  "bg-[#f2a93b]",
  "bg-[#9aa6b8]",
];

function ReceivedNotice() {
  return (
    <p className="mb-4 rounded-xl bg-[#fff6e5] px-4 py-2.5 text-small text-amber-800">
      접수 대기 중인 신청입니다. 화면 오른쪽 위의 &lsquo;심사 접수&rsquo;를 눌러
      검토를 시작하면 서류 확인, 체크리스트, 가치평가를 입력할 수 있습니다.
    </p>
  );
}

function InfoPanel({ application }: { application: Application }) {
  const { project, offer } = application;
  const fundUse = fundUsePlanOf(application);
  const rows: Array<[string, ReactNode]> = [
    ["사업유형", project.category],
    [
      "사업기간",
      <span key="period" className="tabular-nums">
        {projectPeriodOf(application)}
      </span>,
    ],
    [
      "제출 버전",
      <ul key="versions" className="flex flex-col gap-0.5">
        {[...application.submissions].reverse().map((item) => (
          <li
            key={item.version}
            className={`tabular-nums ${item.version === application.submissionVersion ? "font-bold" : "text-foreground/70"}`}
          >
            v{item.version} · {item.kind} · {item.submittedAt.slice(0, 10)}
            {item.version === application.submissionVersion ? " (심사 중)" : ""}
          </li>
        ))}
      </ul>,
    ],
    ["기업 희망 조달금액", eokWonLabel(offer.targetAmountWon)],
    ...(application.status === "APPROVED" && application.approvedAmountWon
      ? ([
          [
            "승인 조달금액",
            <strong key="approved">
              {eokWonLabel(application.approvedAmountWon)}
            </strong>,
          ],
          ["승인 사유", application.approvalReason ?? "-"],
          [
            "승인에 쓴 평가",
            application.approvedValuationRound
              ? `${application.approvedValuationRound}차 · ${application.ipValuation.evaluator ?? "평가기관"}${application.ipValuation.amountWon ? ` · ${formatWon(application.ipValuation.amountWon)}` : ""}`
              : "-",
          ],
        ] as Array<[string, ReactNode]>)
      : []),
    ["1좌 금액", formatWon(offer.unitPriceWon)],
    ["최소 성립 비율", `${offer.minSuccessRatePercent}%`],
    ["사업 개요", project.summary],
  ];
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[1.1fr_1fr]">
      <section
        aria-label="기본 정보"
        className="rounded-xl border border-line bg-white px-5 py-5"
      >
        <h3 className="text-lead font-bold">기본 정보</h3>
        <dl className="mt-4">
          {rows.map(([label, value]) => (
            <div
              key={label}
              className="grid grid-cols-[140px_1fr] border-b border-line/70 text-body last:border-0"
            >
              <dt className="bg-[#f4f6fa] px-4 py-3 text-small text-muted">
                {label}
              </dt>
              <dd className="px-4 py-3 font-medium">{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section
        aria-label="자금 사용 계획"
        className="rounded-xl border border-line bg-white px-5 py-5"
      >
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="text-lead font-bold">자금 사용 계획</h3>
          <span className="text-caption text-muted">
            조달 목표 {eokWonLabel(offer.targetAmountWon)} 기준
          </span>
        </div>
        <div
          role="img"
          aria-label={`자금 사용 비중: ${fundUse.map((item) => `${item.label} ${item.percent}%`).join(", ")}`}
          className="mt-4 flex h-3 overflow-hidden rounded-full bg-[#eef1f5]"
        >
          {fundUse.map((item, index) => (
            <span
              key={item.label}
              className={FUND_USE_COLORS[index % FUND_USE_COLORS.length]}
              style={{ width: `${item.percent}%` }}
            />
          ))}
        </div>
        <table className="mt-4 w-full text-small">
          <thead>
            <tr className="text-muted">
              <th scope="col" className="py-1.5 text-left font-medium">
                사용 항목
              </th>
              <th scope="col" className="py-1.5 text-right font-medium">
                금액
              </th>
              <th scope="col" className="w-16 py-1.5 text-right font-medium">
                비중
              </th>
            </tr>
          </thead>
          <tbody>
            {fundUse.map((item, index) => (
              <tr key={item.label} className="border-t border-line/70">
                <td className="py-2.5">
                  <span className="flex items-center gap-2 font-medium">
                    <span
                      aria-hidden="true"
                      className={`h-2.5 w-2.5 shrink-0 rounded-full ${FUND_USE_COLORS[index % FUND_USE_COLORS.length]}`}
                    />
                    {item.label}
                  </span>
                </td>
                <td className="py-2.5 text-right tabular-nums">
                  {eokWonLabel(item.amountWon)}
                </td>
                <td className="py-2.5 text-right tabular-nums text-foreground/80">
                  {item.percent}%
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-line font-bold">
              <td className="py-2.5">합계</td>
              <td className="py-2.5 text-right tabular-nums">
                {eokWonLabel(offer.targetAmountWon)}
              </td>
              <td className="py-2.5 text-right tabular-nums">100.0%</td>
            </tr>
          </tfoot>
        </table>
        <p className="mt-3 text-caption text-muted">
          사업계획서의 자금 사용 계획을 기준으로 한 시연용 산정값입니다. 공개할
          때는 계획(추정)으로 표시합니다.
        </p>
      </section>
    </div>
  );
}

function ReviewPanel({
  application,
  editable,
}: {
  application: Application;
  editable: boolean;
}) {
  const conditions = approvalConditions(application);
  const { done, total } = checklistProgress(application.checklist);
  return (
    <div className="grid items-start gap-5 xl:grid-cols-[1fr_340px]">
      <ChecklistForm
        applicationId={application.id}
        items={application.checklist}
        editable={editable}
        ipApproved={application.ipValuation.status === "APPROVED"}
      />
      <Card title="심사 확정 조건">
        <ul className="flex flex-col gap-2">
          {conditions.map((condition) => (
            <li
              key={condition.key}
              className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 ${
                condition.met ? "bg-emerald-50" : "bg-[#fdf3f4]"
              }`}
            >
              <span
                aria-hidden="true"
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-caption font-bold text-white ${
                  condition.met ? "bg-emerald-500" : "bg-up"
                }`}
              >
                {condition.met ? "✓" : "!"}
              </span>
              <span className="flex-1 text-body font-medium">
                {condition.label}
              </span>
              <span
                className={`text-small ${condition.met ? "text-emerald-700" : "text-up"}`}
              >
                {condition.detail}
                <span className="sr-only">
                  {condition.met ? " (충족)" : " (미충족)"}
                </span>
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-small text-muted">
          체크리스트 {done} / {total}개 입력. 세 조건을 모두 충족해야 심사를
          확정할 수 있습니다.
        </p>
      </Card>
    </div>
  );
}

function ValuationPanel({
  application,
  editable,
}: {
  application: Application;
  editable: boolean;
}) {
  const valuation = application.ipValuation;
  const requestable =
    editable &&
    (valuation.status === "NOT_REGISTERED" ||
      valuation.status === "RETURNED" ||
      valuation.status === "FAILED");
  const decidable =
    valuation.status === "IN_REVIEW" &&
    (editable || application.status === "PENDING_APPROVAL");

  return (
    // 승인 카드는 승인 대기일 때만 오른쪽에 나타나고, 그 외에는 결과가 전체 폭을 쓴다.
    <div
      className={`grid items-start gap-5 ${decidable ? "xl:grid-cols-[1fr_340px]" : ""}`}
    >
      <div className="flex min-w-0 flex-col gap-5">
        {/* 외부 평가를 요청해야 평가 결과가 나타난다. */}
        {valuation.status !== "NOT_REGISTERED" && (
          <ValuationResult
            valuation={valuation}
            rounds={application.valuationRounds}
          />
        )}
        {requestable && (
          <RequestValuationPanel
            applicationId={application.id}
            resubmission={
              valuation.status === "RETURNED" || valuation.status === "FAILED"
            }
          />
        )}
        {!requestable && valuation.status === "NOT_REGISTERED" && (
          <Card>
            <p className="py-10 text-center text-body text-muted">
              {application.status === "RECEIVED"
                ? "심사 접수 후 외부 심사·가치평가를 요청할 수 있습니다."
                : "외부 심사·가치평가를 요청한 이력이 없습니다."}
            </p>
          </Card>
        )}
      </div>
      {decidable && (
        <IpValuationDecision
          applicationId={application.id}
          canDecide={currentUser.role === APPROVER_ROLE}
          isRegistrant={valuation.registeredBy === currentUser.name}
          registeredBy={valuation.registeredBy}
        />
      )}
    </div>
  );
}

export const ReviewDetail = asyncView(async function ReviewDetail({
  application,
  initialTab,
}: {
  application: Application;
  initialTab: DetailTab;
}) {
  const editable =
    application.status === "REVIEW" || application.status === "SUPPLEMENT";
  const received = application.status === "RECEIVED";
  const open = OPEN_STATUSES.includes(application.status);
  const canReject = received || open;
  const canConfirm = open;

  const panels: Record<DetailTab, ReactNode> = {
    info: <InfoPanel application={application} />,
    docs: (
      <>
        {received && <ReceivedNotice />}
        <DocumentReview
          applicationId={application.id}
          documents={application.documents}
          editable={editable}
        />
      </>
    ),
    review: (
      <>
        {received && <ReceivedNotice />}
        <ReviewPanel application={application} editable={editable} />
      </>
    ),
    valuation: (
      <>
        {received && <ReceivedNotice />}
        <ValuationPanel application={application} editable={editable} />
      </>
    ),
    history: <HistoryTimeline history={application.history} />,
  };

  const finished =
    application.status === "APPROVED" || application.status === "REJECTED";

  return (
    <ReviewDetailShell
      key={application.id}
      applicationId={application.id}
      title={application.project.title}
      initialTab={initialTab}
      docCount={application.documents.length}
      canReject={canReject}
      canConfirm={canConfirm}
      confirmDisabledReason={
        received
          ? "먼저 심사 접수를 처리해 주세요."
          : finished
            ? "이미 심사가 끝난 신청입니다."
            : "현재 상태에서는 확정할 수 없습니다."
      }
      rejectDisabledReason="이미 심사가 끝난 신청입니다."
      desiredAmountWon={application.offer.targetAmountWon}
      unitPriceWon={application.offer.unitPriceWon}
      valuationAmountWon={application.ipValuation.amountWon}
      subtitle={
        <>
          <span className="tabular-nums">{application.id}</span>
          <span aria-hidden="true" className="h-3 w-px bg-line" />
          <span>{application.company.name}</span>
          <span aria-hidden="true" className="h-3 w-px bg-line" />
          <span className="tabular-nums">
            접수일 {formatKstDate(application.submittedAt)}
          </span>
          <StatusBadge status={application.status} />
        </>
      }
      panels={panels}
    />
  );
});
