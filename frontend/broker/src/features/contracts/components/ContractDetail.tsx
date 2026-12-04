import type { ReactNode } from "react";
import { approvedAmountOf, eokWonLabel } from "@/features/applications/metrics";
import type { HistoryEntry } from "@/features/applications/types";
import { formatKstDate, formatKstDateTime } from "@/shared/lib/datetime";
import { formatWon } from "@/shared/lib/money";
import { FileTextIcon } from "@/shared/ui/icons";
import type { ContractRow } from "../store";
import { CHANGE_ACTIONS, hasValidConsent, type ContractStatus } from "../types";
import { ContractDetailShell } from "./ContractDetailShell";
import { ContractMemo } from "./ContractMemo";
import { ContractStatusBadge } from "./ContractStatusBadge";

const panel = "rounded-xl border border-line bg-white px-5 py-4";

function InfoList({
  rows,
  labelWidth = 120,
}: {
  rows: Array<[string, ReactNode]>;
  labelWidth?: number;
}) {
  return (
    <dl>
      {rows.map(([label, value]) => (
        <div
          key={label}
          style={{ gridTemplateColumns: `${labelWidth}px 1fr` }}
          className="grid border-b border-line/70 text-body last:border-0"
        >
          <dt className="bg-[#f4f6fa] px-4 py-2.5 text-small text-muted">
            {label}
          </dt>
          <dd className="px-4 py-2.5 font-medium">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function lastAt(history: HistoryEntry[], action: string): string | undefined {
  return [...history].reverse().find((entry) => entry.action === action)?.at;
}

const STEPS = ["계약 작성", "기업 검토", "계약 체결", "청약 공고 연계"];

// 상태별로 지금 진행 중인 단계(0부터). 그보다 앞 단계는 완료로 본다.
const CURRENT_STEP: Record<ContractStatus, number> = {
  DRAFT: 0,
  OFFERED: 1,
  CHANGING: 1,
  CONCLUDED: 3,
};

function Progress({ row }: { row: ContractRow }) {
  const { contract } = row;
  const current = CURRENT_STEP[contract.status];
  const dates = [
    formatKstDate(contract.draftedAt),
    lastAt(contract.history, "기업 검토 요청"),
    lastAt(contract.history, "계약 체결 완료"),
    undefined,
  ].map((value, index) =>
    index === 0 || !value ? value : formatKstDate(value),
  );
  const consented = hasValidConsent(contract);
  const currentNote =
    contract.status === "CONCLUDED"
      ? "등록 대기"
      : contract.status === "DRAFT"
        ? "진행 중"
        : consented
          ? "동의 완료"
          : contract.status === "CHANGING"
            ? "재동의 대기"
            : "동의 대기";

  return (
    <section aria-label="계약 진행 현황" className={panel}>
      <h3 className="text-lead font-bold">계약 진행 현황</h3>
      <ol className="mt-5 grid grid-cols-4">
        {STEPS.map((label, index) => {
          const done = index < current;
          const active = index === current;
          return (
            <li
              key={label}
              className="relative flex flex-col items-center text-center"
            >
              {index > 0 && (
                <span
                  aria-hidden="true"
                  className={`absolute right-1/2 top-4 h-0.5 w-full -translate-y-1/2 ${index <= current ? "bg-accent" : "bg-line"}`}
                />
              )}
              <span
                className={`relative z-10 flex h-8 w-8 items-center justify-center rounded-full text-small font-bold ${
                  done
                    ? "bg-accent text-white"
                    : active
                      ? "border-2 border-accent bg-white text-accent shadow-[0_0_0_4px_#dcebf6]"
                      : "border-2 border-line bg-white text-muted"
                }`}
              >
                {done ? (
                  <svg
                    viewBox="0 0 16 16"
                    className="h-4 w-4"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M3.5 8.5l3 3 6-6.5" />
                  </svg>
                ) : (
                  index + 1
                )}
              </span>
              <span
                className={`mt-2.5 text-small ${active || done ? "font-bold" : "text-muted"}`}
              >
                {label}
              </span>
              <span
                className={`mt-0.5 text-caption tabular-nums ${active ? "font-bold text-accent" : "text-muted"}`}
              >
                {active
                  ? currentNote
                  : done || index === 0
                    ? (dates[index] ?? "")
                    : " "}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function Timeline({
  entries,
  empty,
}: {
  entries: HistoryEntry[];
  empty: string;
}) {
  if (entries.length === 0) {
    return (
      <p className={`${panel} py-12 text-center text-body text-muted`}>
        {empty}
      </p>
    );
  }
  return (
    <ol
      className={`${panel} relative flex flex-col gap-4 before:absolute before:bottom-6 before:left-[25px] before:top-6 before:w-px before:bg-line`}
    >
      {[...entries].reverse().map((entry, index) => (
        <li key={`${entry.at}-${index}`} className="relative flex gap-3 pl-6">
          <span
            aria-hidden="true"
            className="absolute left-0 top-1.5 h-[11px] w-[11px] rounded-full bg-accent ring-4 ring-white"
          />
          <div className="min-w-0">
            <p className="text-body">
              <span className="font-bold">{entry.action}</span>
              <span className="text-muted"> · {entry.actor}</span>
            </p>
            {entry.note && (
              <p className="mt-0.5 text-small text-foreground/80">
                {entry.note}
              </p>
            )}
            <time className="mt-0.5 block text-caption tabular-nums text-muted">
              {formatKstDateTime(entry.at)}
            </time>
          </div>
        </li>
      ))}
    </ol>
  );
}

export function ContractDetail({ row }: { row: ContractRow }) {
  const { contract, application, request } = row;
  const companyName = application.company.name;
  const consentLabel = hasValidConsent(contract)
    ? `동의 완료 · v${contract.consent!.version} · ${contract.consent!.by} · ${formatKstDateTime(contract.consent!.at)}`
    : contract.status === "DRAFT"
      ? "검토 요청 전"
      : `동의 대기 · 계약서 v${contract.version}`;

  const left = (
    <section aria-label="계약 기본 정보" className={panel}>
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-lead font-bold">계약 기본 정보</h3>
        <ContractStatusBadge status={contract.status} />
      </div>
      <div className="mt-4">
        <InfoList
          rows={[
            [
              "계약번호",
              <span key="id" className="tabular-nums">
                {contract.id}
              </span>,
            ],
            ["사업명", application.project.title],
            ["기업명", companyName],
            ["계약 유형", contract.type],
            ["계약금액", eokWonLabel(approvedAmountOf(application))],
            ["발행인 동의", consentLabel],
            [
              "계약일(작성일)",
              <span key="at" className="tabular-nums">
                {formatKstDate(contract.draftedAt)}
              </span>,
            ],
            [
              "계약 상태",
              <ContractStatusBadge key="st" status={contract.status} plain />,
            ],
          ]}
        />
      </div>
    </section>
  );

  const terms = (
    <div className="grid items-start gap-4 xl:grid-cols-[1.25fr_1fr]">
      <section aria-label="주요 계약 조건" className={panel}>
        <h3 className="text-lead font-bold">주요 계약 조건</h3>
        <div className="mt-4">
          <InfoList
            labelWidth={110}
            rows={[
              [
                "수익배분 구조",
                `기업 ${contract.companySharePercent}%  |  투자자 ${100 - contract.companySharePercent}%`,
              ],
              ["모집금액", eokWonLabel(approvedAmountOf(application))],
              ["1좌 금액", formatWon(request.unitPriceWon)],
              ["최소 성립 비율", `${request.minSuccessRatePercent}%`],
              [
                "공모 예정 기간",
                <span key="p" className="tabular-nums">
                  {request.offerFrom} ~ {request.offerTo}
                </span>,
              ],
              ["투자금 사용 목적", contract.purpose],
              ["주요 권리", contract.rights],
            ]}
          />
        </div>
      </section>
      <div className="flex flex-col gap-4">
        <Progress row={row} />
        <ContractMemo
          key={contract.id}
          contractId={contract.id}
          initialMemo={contract.memo}
        />
      </div>
    </div>
  );

  const docs = (
    <section aria-label="계약서" className={`${panel} max-w-[720px]`}>
      <h3 className="flex items-center gap-2 text-lead font-bold">
        <FileTextIcon className="h-5 w-5 text-accent" />
        계약서
        <span className="text-small font-normal text-muted">
          현재 v{contract.version}
        </span>
      </h3>
      <ul className="mt-3 flex flex-col gap-1.5">
        {Array.from(
          { length: contract.version },
          (_, index) => contract.version - index,
        ).map((version) => (
          <li
            key={version}
            className="flex items-center gap-2.5 rounded-lg border border-line px-3 py-2.5 text-small"
          >
            <FileTextIcon className="h-4 w-4 shrink-0 text-accent" />
            <span className="min-w-0 flex-1 truncate font-medium">
              투자계약서_{companyName}_v{version}.pdf
            </span>
            {version === contract.version && (
              <span className="shrink-0 rounded-full bg-[#e6f1f8] px-2 py-0.5 text-caption font-bold text-accent">
                현재본
              </span>
            )}
          </li>
        ))}
      </ul>
      <p className="mt-3 text-small text-muted">
        계약서를 수정할 때마다 새 버전이 생기고, 이전 버전은 보관됩니다. (시연
        데이터)
      </p>
    </section>
  );

  const review = (
    <Timeline
      entries={contract.history.filter(
        (entry) => !CHANGE_ACTIONS.includes(entry.action),
      )}
      empty="검토 이력이 없습니다."
    />
  );
  const changes = (
    <Timeline
      entries={contract.history.filter((entry) =>
        CHANGE_ACTIONS.includes(entry.action),
      )}
      empty="변경 이력이 없습니다."
    />
  );

  return (
    <ContractDetailShell
      key={contract.id}
      contractId={contract.id}
      status={contract.status}
      companyShare={contract.companySharePercent}
      purpose={contract.purpose}
      version={contract.version}
      consentOk={hasValidConsent(contract)}
      left={left}
      panels={{ terms, docs, review, changes }}
    />
  );
}
