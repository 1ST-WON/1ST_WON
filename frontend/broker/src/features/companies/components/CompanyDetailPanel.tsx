import type { ReactNode } from "react";
import { formatKstDateTime } from "@/shared/lib/datetime";
import { ClockIcon, UserCircleIcon } from "@/shared/ui/icons";
import { ocrByDocument } from "../ocr";
import { checklistOf } from "../store";
import { DECIDABLE_STATUSES, type CompanyRegistration } from "../types";
import { CompanyDetailTabs } from "./CompanyDetailTabs";
import { CompanyStatusBadge } from "./CompanyStatusBadge";
import { DecisionActions } from "./DecisionActions";
import {
  DocumentPreview,
  DocumentViewerProvider,
  SubmittedDocuments,
} from "./DocumentViewer";
import { ReviewChecklist } from "./ReviewChecklist";
import { ReviewMemo } from "./ReviewMemo";

const panel = "rounded-xl border border-line bg-white px-4 py-4";
const introLabel =
  "w-[84px] shrink-0 rounded-full bg-[#e6f1f8] px-3 py-0.5 text-center text-caption font-bold text-accent";

function InfoTable({ company }: { company: CompanyRegistration }) {
  const rows: Array<[string, ReactNode]> = [
    ["기업명", company.name],
    [
      "사업자등록번호",
      <span key="biz" className="tabular-nums">
        {company.businessNumber}
      </span>,
    ],
    ["업종", company.industry],
    ["대표자명", company.ceo],
    [
      "설립일",
      <span key="founded" className="tabular-nums">
        {company.foundedOn}
      </span>,
    ],
    ["본사 주소", company.address],
    ["담당자", `${company.manager.name} ${company.manager.position}`],
    [
      "연락처",
      <span
        key="contact"
        className="break-all"
      >{`${company.manager.phone} / ${company.manager.email}`}</span>,
    ],
  ];
  return (
    <dl className="overflow-hidden rounded-xl bg-[#f7f9fc]">
      {rows.map(([label, value]) => (
        <div
          key={label}
          className="grid grid-cols-[140px_1fr] border-b border-white text-body last:border-0"
        >
          <dt className="bg-[#f0f3f8] px-4 py-2.5 text-small text-muted">
            {label}
          </dt>
          <dd className="px-4 py-2.5 font-medium">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Intro({ company }: { company: CompanyRegistration }) {
  return (
    <section aria-label="기업 소개 및 사업 개요" className={panel}>
      <h3 className="text-lead font-bold">기업 소개 / 사업 개요</h3>
      <p className="mt-3 text-small leading-relaxed text-foreground/85">
        {company.intro.summary}
      </p>

      <dl className="mt-4 flex flex-col gap-3 text-small">
        <div className="flex items-start gap-3">
          <dt className={introLabel}>주요 사업</dt>
          <dd className="pt-0.5">{company.intro.mainBusiness}</dd>
        </div>
        <div className="flex items-start gap-3">
          <dt className={introLabel}>제품·서비스</dt>
          <dd className="pt-0.5">
            <ul className="flex list-disc flex-col gap-0.5 pl-4 marker:text-muted">
              {company.intro.products.map((product) => (
                <li key={product}>{product}</li>
              ))}
            </ul>
          </dd>
        </div>
        <div className="flex items-start gap-3">
          <dt className={introLabel}>주요 고객</dt>
          <dd className="pt-0.5">{company.intro.customers}</dd>
        </div>
        <div className="flex items-start gap-3">
          <dt className={introLabel}>핵심 경쟁력</dt>
          <dd className="pt-0.5">
            <ul className="flex list-disc flex-col gap-0.5 pl-4 marker:text-muted">
              {company.intro.strengths.map((strength) => (
                <li key={strength}>{strength}</li>
              ))}
            </ul>
          </dd>
        </div>
        <div className="flex items-start gap-3">
          <dt className={introLabel}>매출 규모</dt>
          <dd className="pt-0.5 tabular-nums">{company.intro.revenue}</dd>
        </div>
        <div className="flex items-start gap-3">
          <dt className={introLabel}>임직원 수</dt>
          <dd className="pt-0.5 tabular-nums">{company.intro.headcount}</dd>
        </div>
      </dl>
    </section>
  );
}

function History({ company }: { company: CompanyRegistration }) {
  const entries = company.history;
  return (
    <section aria-label="처리 이력" className={`${panel} max-w-[640px]`}>
      <h3 className="flex items-center gap-2 text-body font-bold">
        <ClockIcon className="h-5 w-5 text-accent" />
        처리 이력
        <span className="text-caption font-normal text-muted">
          총 {entries.length}건
        </span>
      </h3>
      <ol className="mt-4 flex flex-col gap-3">
        {entries.map((entry, index) => {
          const last = index === entries.length - 1;
          return (
            <li
              key={`${entry.at}-${index}`}
              className="grid grid-cols-[14px_1fr] gap-3 text-small"
            >
              <span
                aria-hidden="true"
                className={`mt-1.5 h-2.5 w-2.5 rounded-full ${last ? "bg-accent ring-4 ring-accent/20" : "bg-accent/60"}`}
              />
              <div className="min-w-0">
                <p className={last ? "font-bold" : "font-medium"}>
                  {entry.action}
                  <span className="font-normal text-muted">
                    {" "}
                    · {entry.actor}
                  </span>
                </p>
                {entry.note && (
                  <p className="mt-0.5 whitespace-pre-line text-caption text-foreground/80">
                    {entry.note}
                  </p>
                )}
                <time className="text-caption tabular-nums text-muted">
                  {formatKstDateTime(entry.at)}
                </time>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

export function CompanyDetailPanel({
  company,
}: {
  company: CompanyRegistration;
}) {
  const editable = DECIDABLE_STATUSES.includes(company.status);
  const decision = [...company.history]
    .reverse()
    .find((entry) => entry.action === "승인" || entry.action === "반려");
  const rows = checklistOf(company);

  return (
    <section
      aria-label={`${company.name} 상세`}
      className="flex min-w-0 flex-col rounded-2xl border border-line bg-white px-6 py-5 shadow-card"
    >
      <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h2 className="text-title font-bold">{company.name}</h2>
            <span className="text-small text-muted">
              (신청번호 {company.id})
            </span>
            <CompanyStatusBadge status={company.status} size="lg" />
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-small text-muted">
            <span>
              접수일{" "}
              <span className="tabular-nums text-foreground/80">
                {formatKstDateTime(company.appliedAt)}
              </span>
            </span>
            <span aria-hidden="true" className="h-3 w-px bg-line" />
            <span className="flex items-center gap-1.5">
              심사담당
              <span className="flex items-center gap-1 rounded-full bg-[#f1f4f9] px-3 py-1 font-medium text-foreground/80">
                <UserCircleIcon className="h-4 w-4" />
                {company.assignee ?? "미지정"}
              </span>
            </span>
          </div>
        </div>
        <DecisionActions
          key={company.id}
          companyId={company.id}
          companyName={company.name}
          enabled={editable}
          disabledReason={
            company.status === "SUPPLEMENT"
              ? "보완 요청 중인 신청입니다. 기업이 재제출하면 처리할 수 있습니다."
              : "이미 처리가 끝난 신청입니다."
          }
        />
      </header>

      {decision?.note && (
        <p
          className={`mt-3 rounded-xl px-4 py-2.5 text-small ${decision.action === "승인" ? "bg-emerald-50 text-emerald-700" : "bg-[#fdecee] text-up"}`}
        >
          {decision.action} 사유: {decision.note}
        </p>
      )}
      {company.status === "SUPPLEMENT" && (
        <p className="mt-3 rounded-xl bg-[#fff6e5] px-4 py-2.5 text-small text-amber-800">
          보완 요청 중입니다. 기업이 자료를 다시 제출한 뒤 검토를 이어갈 수
          있습니다.
        </p>
      )}

      <DocumentViewerProvider
        evidences={company.evidences}
        ocr={ocrByDocument(company)}
      >
        <CompanyDetailTabs
          docCount={company.evidences.length}
          checkDone={rows.filter((row) => row.done).length}
          checkTotal={rows.length}
          basic={
            <div className="grid items-start gap-5 lg:grid-cols-[1.15fr_1fr]">
              <InfoTable company={company} />
              <Intro company={company} />
            </div>
          }
          docs={
            <div className="grid items-start gap-5 lg:grid-cols-2">
              <SubmittedDocuments />
              <DocumentPreview />
            </div>
          }
          checklist={
            <div className="grid items-start gap-5 lg:grid-cols-2">
              <ReviewChecklist
                companyId={company.id}
                rows={rows}
                editable={editable}
              />
              <ReviewMemo
                companyId={company.id}
                initialMemo={company.memo}
                editable={editable}
              />
            </div>
          }
          history={<History company={company} />}
        />
      </DocumentViewerProvider>
    </section>
  );
}
