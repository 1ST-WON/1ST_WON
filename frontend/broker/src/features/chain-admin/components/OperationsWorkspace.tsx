import { asyncView } from "@/shared/ui/asyncView";
import { read } from "@/shared/api/portal";
import Link from "@/shared/ui/Link";
import { formatKstDateTime } from "@/shared/lib/datetime";
import { PageHeader } from "@/shared/ui/PageHeader";
import { failureMessageOf } from "@/shared/api/errors";
import { shorten } from "@/features/token-issuance/chain";

import { OPERATION_TYPE_LABELS, type ChainOperation } from "../types";
import { ChainWorkspaceSkeleton } from "./SecuritiesWorkspace";
import {
  AttemptText,
  InfoRows,
  OperationText,
  linkClass,
  panel,
  rowClass,
  th,
} from "./common";

type RawSearchParams = Record<string, string | string[] | undefined>;

function single(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function Detail({
  operation,
  highlight,
}: {
  operation: ChainOperation;
  highlight?: string;
}) {
  const failure = failureMessageOf(operation.failureCode);
  return (
    <section aria-label="체인 작업 상세" className={panel}>
      <header className="flex flex-wrap items-baseline gap-3">
        <h2 className="text-title-lg font-bold">작업 상세</h2>
        <span className="text-small tabular-nums text-muted">
          {operation.operationId}
        </span>
        <OperationText status={operation.status} />
      </header>
      <div className="mt-4 grid items-start gap-4 xl:grid-cols-[360px_1fr]">
        <InfoRows
          labelWidth={110}
          rows={[
            ["업무", OPERATION_TYPE_LABELS[operation.type]],
            ["상품", operation.productNo],
            ["단계(phase)", operation.phase],
            ["시작", formatKstDateTime(operation.startedAt)],
            ["실패 코드", operation.failureCode ?? "-"],
          ]}
        />
        <div>
          {failure && (
            <p
              role="alert"
              className="mb-3 rounded-xl bg-[#fdecee] px-4 py-2.5 text-small font-medium text-up"
            >
              {operation.failureCode}: {failure}
            </p>
          )}
          <h3 className="mb-2 text-lead font-bold">
            제출 시도 ({operation.attempts.length})
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-small">
              <thead>
                <tr className="bg-[#f1f4f9] text-muted">
                  <th scope="col" className={`${th} text-left`}>
                    시도
                  </th>
                  <th scope="col" className={`${th} text-left`}>
                    상태
                  </th>
                  <th scope="col" className={`${th} text-right`}>
                    nonce
                  </th>
                  <th scope="col" className={`${th} text-left`}>
                    서명 주소
                  </th>
                  <th scope="col" className={`${th} text-left`}>
                    거래 해시
                  </th>
                  <th scope="col" className={`${th} text-left`}>
                    영수증·블록
                  </th>
                </tr>
              </thead>
              <tbody>
                {operation.attempts.map((attempt) => (
                  <tr
                    key={attempt.attemptId}
                    className={`border-b border-line/70 align-top last:border-0 ${attempt.attemptId === highlight ? "bg-[#fff8e1]" : ""}`}
                  >
                    <td className="px-3 py-3 tabular-nums">
                      {attempt.attemptId}
                    </td>
                    <td className="px-3 py-3">
                      <AttemptText status={attempt.status} />
                      {attempt.note && (
                        <p className="mt-1 max-w-[220px] text-caption text-muted">
                          {attempt.note}
                        </p>
                      )}
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums">
                      {attempt.nonce}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 tabular-nums">
                      {shorten(attempt.signerAddress)}
                    </td>
                    <td
                      className="whitespace-nowrap px-3 py-3 tabular-nums"
                      title={attempt.txHash}
                    >
                      {shorten(attempt.txHash)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 tabular-nums">
                      {attempt.receiptStatus === null
                        ? "영수증 없음"
                        : attempt.receiptStatus === 1
                          ? "성공(1)"
                          : "실패(0)"}
                      {attempt.blockNumber !== undefined && (
                        <span className="block text-caption text-muted">
                          블록 #{attempt.blockNumber.toLocaleString("ko-KR")}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-caption text-muted">
            결과 불명(UNKNOWN)은 기존 거래 해시·nonce로 조회해 해소하고,
            교체(REPLACED)는 같은 작업·주소·nonce의 새 시도입니다. 해시와 블록은
            시연용 값입니다.
          </p>
        </div>
      </div>
    </section>
  );
}

export const OperationsWorkspace = asyncView(
  async function OperationsWorkspace({
    searchParams,
  }: {
    searchParams: Promise<RawSearchParams>;
  }) {
    const raw = await searchParams;
    const tx = (single(raw.tx) ?? "").trim();
    const found = tx
      ? await read<typeof import("../store").findByTxHash>(
          "features/chain-admin/store/findByTxHash",
          tx,
        )
      : null;
    const operations = await read<typeof import("../store").listOperations>(
      "features/chain-admin/store/listOperations",
    );
    const opId = found?.operation.operationId ?? single(raw.op);
    const detail =
      (opId
        ? await read<typeof import("../store").getOperation>(
            "features/chain-admin/store/getOperation",
            opId,
          )
        : null) ??
      operations[0] ??
      null;

    return (
      <>
        <PageHeader
          breadcrumbs={[
            { label: "홈", href: "/" },
            { label: "토큰·체인" },
            { label: "체인 작업 이력" },
          ]}
          title="체인 작업 이력"
          description="온체인 작업의 단계와 제출 시도(서명·제출·영수증)를 확인합니다."
        />
        <form
          action="/chain-operations"
          className="flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-white px-5 py-4 shadow-card"
        >
          <label htmlFor="tx" className="text-small font-bold">
            거래 해시로 찾기
          </label>
          <input
            id="tx"
            name="tx"
            defaultValue={tx}
            spellCheck={false}
            placeholder="0x… (64자리)"
            className="h-10 min-w-[320px] flex-1 rounded-xl border border-line bg-[#f4f7fb] px-3 text-small tabular-nums outline-none focus:border-accent focus:bg-white"
          />
          <button
            type="submit"
            className="h-10 rounded-xl bg-accent px-5 text-small font-bold text-white hover:brightness-95"
          >
            조회
          </button>
          {tx && !found && (
            <p role="alert" className="w-full text-small font-medium text-up">
              이 거래 해시와 연결된 작업이 없습니다.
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
              총 {operations.length}건
            </span>
          </h2>
          {operations.length === 0 ? (
            <p className="py-20 text-center text-body text-muted">
              체인 작업이 없습니다.
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[820px] text-small">
                <thead>
                  <tr className="bg-[#f1f4f9] text-muted">
                    <th scope="col" className={`${th} text-left`}>
                      작업 ID
                    </th>
                    <th scope="col" className={`${th} text-left`}>
                      업무
                    </th>
                    <th scope="col" className={`${th} text-left`}>
                      상품
                    </th>
                    <th scope="col" className={`${th} text-left`}>
                      단계
                    </th>
                    <th scope="col" className={`${th} text-left`}>
                      상태
                    </th>
                    <th scope="col" className={`${th} text-right`}>
                      시도
                    </th>
                    <th scope="col" className={`${th} text-left`}>
                      시작
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {operations.map((operation) => {
                    const selected =
                      operation.operationId === detail?.operationId;
                    return (
                      <tr
                        key={operation.operationId}
                        className={rowClass(selected)}
                      >
                        <td className="whitespace-nowrap px-3 py-3.5 tabular-nums">
                          <Link
                            href={`/chain-operations?op=${operation.operationId}#detail`}
                            aria-current={selected ? "true" : undefined}
                            className={linkClass}
                          >
                            {operation.operationId}
                          </Link>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3.5">
                          {OPERATION_TYPE_LABELS[operation.type]}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3.5 tabular-nums">
                          {operation.productNo}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3.5">
                          {operation.phase}
                        </td>
                        <td className="px-3 py-3.5">
                          <OperationText status={operation.status} />
                        </td>
                        <td className="px-3 py-3.5 text-right tabular-nums">
                          {operation.attempts.length}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3.5 tabular-nums">
                          {formatKstDateTime(operation.startedAt)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
        <div id="detail" aria-hidden className="-mt-5 h-0 scroll-mt-20" />
        {detail && <Detail operation={detail} highlight={found?.attemptId} />}
      </>
    );
  },
);

export { ChainWorkspaceSkeleton };
