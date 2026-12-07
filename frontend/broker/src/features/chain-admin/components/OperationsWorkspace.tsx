import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { z } from "zod";
import { BrokerApiError } from "@/shared/api/require-data";
import { formatKstDateTime } from "@/shared/lib/datetime";
import { PageHeader } from "@/shared/ui/PageHeader";
import {
  chainAttempt,
  chainOperation,
  chainOperations,
  securityChoice,
  securityChoices,
  type OperationDetail,
} from "../api";
import {
  ATTEMPT_LABELS,
  OPERATION_LABELS,
  type AttemptStatus,
  type OperationStatus,
} from "../types";
import {
  AttemptText,
  InfoRows,
  OperationText,
  panel,
  rowClass,
  th,
} from "./common";

const types: Record<string, string> = {
  REGISTRATION: "컨트랙트 등록",
  IDENTITY_REGISTRATION: "신원 등록",
  ISSUANCE: "최초 발행",
  CLOSEOUT_PAUSE: "종료 전 이전 정지",
  REDEMPTION: "소각",
  EXECUTION: "체결 이전",
  SELL_ORDER_APPROVAL: "매도 위임",
  TRANSFER_RESTRICTION: "이전 제한",
  TRADING_SUSPENSION: "거래 정지",
  TRADING_RESUMPTION: "거래 재개",
};
const columns = ["작업 ID", "업무", "상품", "단계", "상태", "시도", "시작"];
const attemptColumns = [
  "시도",
  "상태",
  "nonce",
  "서명 주소",
  "거래 해시",
  "영수증·블록",
];
const hash = z.string().regex(/^0x[0-9a-fA-F]{64}$/);
const uuid = z.uuid();

function OperationBadge({ status }: { status: string }) {
  return Object.hasOwn(OPERATION_LABELS, status) ? (
    <OperationText status={status as OperationStatus} />
  ) : (
    status
  );
}

function HeaderRow({ labels }: { labels: string[] }) {
  return (
    <thead>
      <tr className="bg-[#f1f4f9] text-muted">
        {labels.map((label) => (
          <th scope="col" key={label} className={`${th} text-left`}>
            {label}
          </th>
        ))}
      </tr>
    </thead>
  );
}

function Detail({
  detail,
  matchedAttempt,
}: {
  detail: OperationDetail;
  matchedAttempt?: string;
}) {
  const { operation, failureCode, attempts, steps } = detail;
  return (
    <section aria-label="체인 작업 상세" className={panel}>
      <header className="flex flex-wrap items-baseline gap-3">
        <h2 className="text-title-lg font-bold">작업 상세</h2>
        <span className="text-small text-muted">{operation.operationId}</span>
        <OperationBadge status={operation.status} />
      </header>
      <div className="mt-4 grid items-start gap-4 xl:grid-cols-[360px_1fr]">
        <div>
          <InfoRows
            labelWidth={110}
            rows={[
              [
                "업무",
                types[operation.operationType] ?? operation.operationType,
              ],
              ["상품", `${operation.securityCode} · ${operation.productName}`],
              ["단계(phase)", operation.phase],
              ["시작", formatKstDateTime(operation.startedAt)],
              ["실패 코드", failureCode],
            ]}
          />
          {steps.length > 0 && (
            <div className="mt-4">
              <h3 className="mb-2 text-lead font-bold">작업 단계</h3>
              <InfoRows
                labelWidth={160}
                rows={steps.map((step) => [
                  `${step.sequence}. ${step.stepType}`,
                  step.status,
                ])}
              />
            </div>
          )}
        </div>
        <div>
          <h3 className="mb-2 text-lead font-bold">
            제출 시도 ({attempts.length})
          </h3>
          {attempts.length === 0 ? (
            <p className="py-5 text-small text-muted">
              기록된 제출 시도가 없습니다.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-small">
                <HeaderRow labels={attemptColumns} />
                <tbody>
                  {attempts.map((attempt) => {
                    const matched = attempt.attemptId === matchedAttempt;
                    return (
                      <tr
                        key={attempt.attemptId}
                        className={`border-b border-line/70 align-top last:border-0 ${matched ? "bg-[#fff8e1]" : ""}`}
                      >
                        <td className="break-all px-3 py-3">
                          {attempt.attemptId}
                          {matched && (
                            <span className="block font-bold text-brand">
                              검색 일치
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3">
                          {Object.hasOwn(
                            ATTEMPT_LABELS,
                            attempt.submissionStatus,
                          ) ? (
                            <AttemptText
                              status={attempt.submissionStatus as AttemptStatus}
                            />
                          ) : (
                            attempt.submissionStatus
                          )}
                          {attempt.failureCode && (
                            <p className="text-caption text-up">
                              {attempt.failureCode}
                            </p>
                          )}
                        </td>
                        <td className="px-3 py-3 tabular-nums">
                          {attempt.nonce}
                        </td>
                        <td className="break-all px-3 py-3">
                          {attempt.signerAddress}
                        </td>
                        <td className="break-all px-3 py-3">
                          {attempt.txHash}
                        </td>
                        <td className="break-all px-3 py-3">
                          {attempt.receiptStatus === 1
                            ? "성공"
                            : attempt.receiptStatus === 0
                              ? "실패"
                              : ""}
                          {attempt.blockNumber && (
                            <span className="block text-caption text-muted">
                              블록 #{attempt.blockNumber}
                            </span>
                          )}
                          {attempt.blockHash && (
                            <span className="block text-caption text-muted">
                              {attempt.blockHash}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

export function OperationsWorkspace() {
  const [params, setParams] = useSearchParams();
  const [securityPage, setSecurityPage] = useState(0);
  const rawSecurity = params.get("securityId") ?? "";
  const securityId = uuid.safeParse(rawSecurity).success ? rawSecurity : "";
  const operationType = params.get("type") ?? "";
  const status = params.get("status") ?? "";
  const txHash = (params.get("tx") ?? "").trim();
  const validHash = hash.safeParse(txHash).success;
  const rawPage = Number(params.get("page"));
  const page = Number.isSafeInteger(rawPage) && rawPage > 0 ? rawPage - 1 : 0;
  const securities = useQuery(securityChoices(securityPage));
  const selected = useQuery({
    ...securityChoice(securityId),
    enabled: !!securityId,
  });
  const list = useQuery(
    chainOperations(securityId, operationType, status, page),
  );
  const match = useQuery({
    ...chainAttempt(txHash.toLowerCase()),
    enabled: validHash,
    retry: false,
  });
  const picked = params.get("op") ?? "";
  const operationId = txHash
    ? (match.data?.operationId ?? "")
    : uuid.safeParse(picked).success
      ? picked
      : (list.data?.items[0]?.operationId ?? "");
  const detail = useQuery({
    ...chainOperation(operationId),
    enabled: !!operationId,
  });
  const notFound =
    match.error instanceof BrokerApiError && match.error.status === 404;
  const options = securities.data?.items ?? [];

  function update(values: Record<string, string>) {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(values)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    setParams(next);
  }
  function filter(key: string, value: string) {
    update({ [key]: value, page: "", op: "", tx: "" });
  }

  return (
    <>
      <PageHeader
        breadcrumbs={[
          { label: "홈", href: "/" },
          { label: "토큰·체인" },
          { label: "체인 작업 이력" },
        ]}
        title="체인 작업 이력"
        description="온체인 작업의 단계와 제출 시도를 확인합니다."
      />
      <form
        key={txHash}
        className="flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-white px-5 py-4 shadow-card"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          update({ tx: String(form.get("tx") ?? "").trim(), op: "" });
        }}
      >
        <label htmlFor="tx" className="text-small font-bold">
          거래 해시로 찾기
        </label>
        <input
          id="tx"
          name="tx"
          defaultValue={txHash}
          spellCheck={false}
          placeholder="0x… (64자리)"
          className="h-10 min-w-[260px] flex-1 rounded-xl border border-line bg-[#f4f7fb] px-3 text-small"
        />
        <button
          type="submit"
          className="h-10 rounded-xl bg-accent px-5 text-small font-bold text-white"
        >
          조회
        </button>
        {txHash && (
          <button
            type="button"
            className="px-3 text-small text-brand"
            onClick={() => update({ tx: "" })}
          >
            검색 지우기
          </button>
        )}
        {txHash && !validHash && (
          <p role="alert" className="w-full text-small text-up">
            0x를 포함한 전체 거래 해시를 입력해 주세요.
          </p>
        )}
        {validHash && match.isPending && (
          <p role="status" className="w-full text-small">
            거래 해시를 조회하는 중입니다.
          </p>
        )}
        {match.error && (
          <p role="alert" className="w-full text-small text-up">
            {notFound
              ? "이 거래 해시와 연결된 작업이 없습니다."
              : match.error.message}
          </p>
        )}
      </form>
      <section
        aria-label="체인 작업 목록"
        className="rounded-2xl border border-line bg-white px-4 py-5 shadow-card"
      >
        <h2 className="flex items-baseline gap-3 px-3 text-title font-bold">
          체인 작업
          <span className="text-small font-normal text-muted">
            총 {list.data?.totalCount ?? 0}건
          </span>
        </h2>
        <div className="mt-3 flex flex-wrap items-center gap-3 px-3 text-small">
          <label>
            종목{" "}
            <select
              value={securityId}
              className="rounded border border-line p-2"
              onChange={(event) => filter("securityId", event.target.value)}
            >
              <option value="">전체 종목</option>
              {securityId &&
                !options.some((item) => item.securityId === securityId) && (
                  <option value={securityId}>
                    {selected.data?.name ?? securityId}
                  </option>
                )}
              {options.map((item) => (
                <option key={item.securityId} value={item.securityId}>
                  {item.securityCode} · {item.name}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            disabled={securityPage === 0}
            className="disabled:opacity-40"
            onClick={() => setSecurityPage(securityPage - 1)}
          >
            이전 종목
          </button>
          <button
            type="button"
            className="disabled:opacity-40"
            disabled={
              (securityPage + 1) * 20 >= (securities.data?.totalCount ?? 0)
            }
            onClick={() => setSecurityPage(securityPage + 1)}
          >
            다음 종목
          </button>
          <label>
            업무{" "}
            <select
              value={operationType}
              className="rounded border border-line p-2"
              onChange={(event) => filter("type", event.target.value)}
            >
              <option value="">전체 업무</option>
              {Object.entries(types).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label>
            상태{" "}
            <select
              value={status}
              className="rounded border border-line p-2"
              onChange={(event) => filter("status", event.target.value)}
            >
              <option value="">전체 상태</option>
              {Object.entries(OPERATION_LABELS).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          {(securities.error || selected.error) && (
            <p role="alert" className="text-up">
              {(securities.error ?? selected.error)?.message}
            </p>
          )}
        </div>
        {list.isPending && (
          <p role="status" className="p-4">
            체인 작업을 조회하는 중입니다.
          </p>
        )}
        {list.error && (
          <p role="alert" className="p-4 text-up">
            {list.error.message}{" "}
            <button
              type="button"
              className="underline"
              onClick={() => void list.refetch()}
            >
              다시 조회
            </button>
          </p>
        )}
        {list.data?.items.length === 0 && (
          <p className="p-10 text-center text-small text-muted">
            조건에 맞는 체인 작업이 없습니다.
          </p>
        )}
        {!!list.data?.items.length && (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[820px] text-small">
              <HeaderRow labels={columns} />
              <tbody>
                {list.data.items.map((item) => (
                  <tr
                    key={item.operationId}
                    className={rowClass(item.operationId === operationId)}
                  >
                    <td className="px-3 py-3">
                      <button
                        type="button"
                        className="break-all text-left font-medium text-brand"
                        aria-pressed={item.operationId === operationId}
                        onClick={() => update({ op: item.operationId, tx: "" })}
                      >
                        {item.operationId}
                      </button>
                    </td>
                    <td className="px-3 py-3">
                      {types[item.operationType] ?? item.operationType}
                    </td>
                    <td className="px-3 py-3">
                      {item.securityCode} · {item.productName}
                    </td>
                    <td className="px-3 py-3">{item.phase}</td>
                    <td className="px-3 py-3">
                      <OperationBadge status={item.status} />
                    </td>
                    <td className="px-3 py-3 tabular-nums">
                      {item.attemptCount}
                    </td>
                    <td className="px-3 py-3 tabular-nums">
                      {formatKstDateTime(item.startedAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {list.data && (
          <nav
            aria-label="페이지 이동"
            className="flex items-center justify-center gap-3 pt-5 text-small"
          >
            <button
              type="button"
              className="disabled:opacity-40"
              disabled={page === 0}
              onClick={() => update({ page: String(page), op: "" })}
            >
              이전
            </button>
            <span>
              {page + 1} / {Math.max(1, Math.ceil(list.data.totalCount / 20))}
            </span>
            <button
              type="button"
              className="disabled:opacity-40"
              disabled={(page + 1) * 20 >= list.data.totalCount}
              onClick={() => update({ page: String(page + 2), op: "" })}
            >
              다음
            </button>
          </nav>
        )}
      </section>
      <div id="detail" className="-mt-5 h-0 scroll-mt-20" aria-hidden />
      {operationId && detail.isPending && (
        <p role="status">작업 상세를 조회하는 중입니다.</p>
      )}
      {detail.error && (
        <p role="alert" className="text-up">
          {detail.error.message}{" "}
          <button
            type="button"
            className="underline"
            onClick={() => void detail.refetch()}
          >
            다시 조회
          </button>
        </p>
      )}
      {detail.data && (
        <Detail detail={detail.data} matchedAttempt={match.data?.attemptId} />
      )}
    </>
  );
}
