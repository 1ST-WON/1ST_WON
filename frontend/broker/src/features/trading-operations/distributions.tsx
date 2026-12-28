import { useQuery } from "@tanstack/react-query";
import type { MouseEvent } from "react";
import { z } from "zod";
import { brokerApi } from "@/shared/api/browser-auth";
import { BrokerDemoGuide, ReviewerPayoutGuide } from "@/shared/BrokerDemoGuide";
import { reviewerPayoutGuide } from "@/features/portal/guide/reviewerTourState";
import { requireData } from "@/shared/api/require-data";
import { kstLocalInputToIso } from "@/shared/lib/datetime";
import { mtsHref } from "@/shared/lib/mts-href";
import { WorkspaceTable } from "@/shared/ui/WorkspacePanels";
import { inputClass } from "@/shared/ui/form";
import {
  Action,
  button,
  date,
  Detail,
  Fields,
  operationKey,
  pageSize,
  QueryContent,
  queryProps,
  reasonInput,
  Section,
  time,
  units,
  useWorkspace,
  won,
  Workspace,
} from "./workspace";

const reports = {
  SUBMITTED: "제출",
  UNDER_REVIEW: "검토 중",
  APPROVED: "승인",
  REJECTED: "반려",
};
const rounds = {
  PENDING: "산정 대기",
  CALCULATED: "산정 완료",
  CONFIRMED: "확정",
  PAYING: "지급 중",
  COMPLETED: "완료",
  ON_HOLD: "보류",
};

function PerformanceDetail({ id }: { id: string }) {
  const query = useQuery({
    queryKey: [...operationKey, "report", id],
    queryFn: async () =>
      requireData(
        await brokerApi.GET("/api/v1/performance-reports/{id}", {
          params: { path: { id } },
        }),
      ),
  });
  const report = query.data;
  const decision =
    (decision: "APPROVED" | "REJECTED") =>
    async ({ reason }: Record<string, string>, key: string) =>
      requireData(
        await brokerApi.POST("/api/v1/performance-reports/{id}/decisions", {
          params: { path: { id }, header: { "Idempotency-Key": key } },
          body: { decision, reason: reason?.trim() },
        }),
      );
  return (
    <Detail
      title="사업 실적 상세"
      actions={
        report?._links?.decide && (
          <>
            <Action label="실적보고 승인" run={decision("APPROVED")} />
            <Action
              label="실적보고 반려"
              inputs={[reasonInput(2000, "반려 사유")]}
              run={decision("REJECTED")}
            />
          </>
        )
      }
    >
      <QueryContent {...queryProps(query)}>
        {report && (
          <div className="grid gap-4 lg:grid-cols-2">
            <Section title="제출 실적">
              <Fields
                rows={[
                  ["제출번호", report.reportId],
                  ["상품명", report.productName],
                  [
                    "기간",
                    [report.periodStart, report.periodEnd]
                      .filter(Boolean)
                      .join(" ~ "),
                  ],
                  ["제출일시", time(report.submittedAt)],
                  ["매출", ""],
                  ["비용", ""],
                  ["순이익", ""],
                  ["사업 요약", report.summary],
                ]}
              />
            </Section>
            <Section title="제출 버전">
              <Fields rows={[["버전", ""]]} />
              <WorkspaceTable
                columns={["제출 서류 ID"]}
                rows={(report.documentIds ?? []).map((documentId) => ({
                  id: documentId,
                  cells: [documentId],
                }))}
              />
            </Section>
            <Section title="처리 이력">
              <Fields
                rows={[
                  [
                    "검토 상태",
                    report.reviewStatus && reports[report.reviewStatus],
                  ],
                  ["처리일시", time(report.decidedAt)],
                  ["처리 사유", report.reason],
                ]}
              />
            </Section>
            <Section title="분배금 산정">
              {report._links?.calculate && report.securityId && (
                <Action
                  label="분배금 산정"
                  inputs={[
                    {
                      name: "recordAt",
                      label: "기준일시 (KST)",
                      type: "datetime-local",
                      validate: z
                        .string()
                        .refine(
                          (value) => kstLocalInputToIso(value) !== null,
                          "기준일시를 확인해 주세요.",
                        ),
                    },
                    {
                      name: "distributableAmount",
                      label: "분배 가능 금액 (원)",
                      validate: z
                        .string()
                        .regex(
                          /^(0|[1-9][0-9]{0,18})$/,
                          "원 단위 금액을 입력해 주세요.",
                        ),
                    },
                  ]}
                  run={async ({ recordAt, distributableAmount }, key) => {
                    const recordInstant = kstLocalInputToIso(recordAt);
                    const securityId = report.securityId;
                    if (!recordInstant || !securityId)
                      throw new Error("산정 기준일시와 종목을 확인해 주세요.");
                    return requireData(
                      await brokerApi.POST(
                        "/api/v1/securities/{id}/distribution-rounds",
                        {
                          params: {
                            path: { id: securityId },
                            header: { "Idempotency-Key": key },
                          },
                          body: {
                            reportId: id,
                            recordAt: recordInstant,
                            timezone: "Asia/Seoul",
                            distributableAmount,
                          },
                        },
                      ),
                    );
                  }}
                />
              )}
            </Section>
          </div>
        )}
      </QueryContent>
    </Detail>
  );
}

export function PerformanceScreen() {
  const workspace = useWorkspace();
  const status = Object.hasOwn(reports, workspace.status)
    ? (workspace.status as keyof typeof reports)
    : undefined;
  const query = useQuery({
    queryKey: [...operationKey, "reports", workspace.page, status],
    queryFn: async () =>
      requireData(
        await brokerApi.GET("/api/v1/performance-reports", {
          params: { query: { page: workspace.page, size: pageSize, status } },
        }),
      ),
  });
  const selectedId = workspace.id || query.data?.items?.[0]?.reportId || "";
  return (
    <Workspace
      title="사업 실적 및 분배금 산정"
      group="권리·사업관리"
      listTitle="사업 실적 목록"
      statuses={reports}
      columns={[
        "제출번호",
        "상품명",
        "기업명",
        "매출",
        "비용",
        "순이익",
        "버전",
        "상태",
        "제출일시",
      ]}
      rows={(query.data?.items ?? []).flatMap((item) =>
        item.reportId
          ? [
              {
                id: item.reportId,
                cells: [
                  item.reportId,
                  item.productName,
                  "",
                  "",
                  "",
                  "",
                  "",
                  item.reviewStatus && reports[item.reviewStatus],
                  time(item.submittedAt),
                ],
              },
            ]
          : [],
      )}
      total={query.data?.totalCount ?? 0}
      {...queryProps(query)}
      workspace={workspace}
      selectedId={selectedId}
    >
      {selectedId && <PerformanceDetail key={selectedId} id={selectedId} />}
    </Workspace>
  );
}

function returnToMts(
  event: MouseEvent<HTMLAnchorElement>,
  distribution: string,
  securityId: string,
) {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const opener = window.opener;
  if (!opener || opener.closed) return;

  const url = new URL(event.currentTarget.href);
  const channel = new MessageChannel();
  event.preventDefault();
  const fallback = window.setTimeout(() => {
    channel.port1.close();
    window.location.assign(url.href);
  }, 800);
  channel.port1.onmessage = (message) => {
    if (message.data !== "won:reviewer-payout-received") return;
    window.clearTimeout(fallback);
    channel.port1.close();
    window.close();
  };
  opener.postMessage(
    { type: "won:reviewer-payout", distribution, securityId },
    url.origin,
    [channel.port2],
  );
}

function RoundDetails({ id, payout }: { id: string; payout: boolean }) {
  const { params } = useWorkspace();
  const guided = payout && params.get("guide") === "wo404";
  const reviewing = payout && params.get("guide") === reviewerPayoutGuide;
  const query = useQuery({
    queryKey: [...operationKey, "round", id],
    queryFn: async () =>
      requireData(
        await brokerApi.GET("/api/v1/distributions/{id}", {
          params: { path: { id } },
        }),
      ),
  });
  const payments = useQuery({
    queryKey: [...operationKey, "round-payments", id],
    queryFn: async () =>
      requireData(
        await brokerApi.GET("/api/v1/distributions/{id}/payments", {
          params: { path: { id } },
        }),
      ),
  });
  const round = query.data;
  const securityId = round?.securityId;
  return (
    <Detail
      title={payout ? "분배금 지급 상세" : "이익분배 정산 상세"}
      actions={
        payout && (
          <>
            {round?._links?.confirm && round.version !== undefined && (
              <Action
                label="지급 금액 확정"
                run={async (_, key) =>
                  requireData(
                    await brokerApi.POST(
                      "/api/v1/distributions/{id}/confirmations",
                      {
                        params: {
                          path: { id },
                          header: { "Idempotency-Key": key },
                        },
                        body: { expectedVersion: round.version! },
                      },
                    ),
                  )
                }
              />
            )}
            {round?._links?.pay && round.payoutRequestId && (
              <Action
                label="지급 실행"
                run={async (_, key) =>
                  requireData(
                    await brokerApi.POST(
                      "/api/v1/distributions/{id}/payments",
                      {
                        params: {
                          path: { id },
                          header: { "Idempotency-Key": key },
                        },
                        body: { payoutRequestId: round.payoutRequestId! },
                      },
                    ),
                  )
                }
              />
            )}
          </>
        )
      }
    >
      <QueryContent {...queryProps(query)}>
        {round && (
          <div className="grid gap-4 lg:grid-cols-2">
            <Section title={payout ? "지급 요청" : "정산 요약"}>
              <Fields
                rows={[
                  ["회차 ID", id],
                  ["상품명", round.productName],
                  ["기업명", round.companyName],
                  ["기준일시", time(round.recordAt)],
                  ["확정일시", time(round.confirmedAt)],
                  ["지급 요청 ID", round.payoutRequestId],
                ]}
              />
            </Section>
            <Section title={payout ? "지급 전 확인" : "정합성 확인"}>
              <Fields
                rows={[
                  ["상태", round.status && rounds[round.status]],
                  ["대상 권리자", round.rightsHolderCount],
                  ["지급 대상", round.recipientCount],
                  ["기준일 보유 수량", units(round.eligibleQuantity)],
                  ["분배금 총액", won(round.distributableAmount)],
                  ["기업 몫", won(round.issuerAmount)],
                  ["지급 예정액", won(round.totalPayableAmount)],
                  ["지급 완료액", won(round.totalPaidAmount)],
                  ["미완료액", won(round.outstandingAmount)],
                ]}
              />
            </Section>
            <Section title={payout ? "계좌별 지급 결과" : "계좌별 내역"}>
              <QueryContent {...queryProps(payments)}>
                <WorkspaceTable
                  columns={[
                    "계좌 ID",
                    "보유좌수",
                    "예정액",
                    "지급액",
                    "상태",
                    "지급 참조",
                  ]}
                  rows={(payments.data?.lines ?? []).flatMap((line) =>
                    line.accountId
                      ? [
                          {
                            id: line.accountId,
                            cells: [
                              line.accountId,
                              units(line.eligibleQuantity),
                              won(line.payableAmount),
                              won(line.paidAmount),
                              line.status ?? "",
                              line.paymentReference ?? "",
                            ],
                          },
                        ]
                      : [],
                  )}
                />
              </QueryContent>
            </Section>
            <Section title="처리 이력">
              <WorkspaceTable
                columns={["처리", "일시"]}
                rows={(round.history ?? []).map((item, index) => ({
                  id: String(index),
                  cells: [item.action ?? "", time(item.at)],
                }))}
              />
            </Section>
            {payout && round.status === "COMPLETED" && securityId && (
              <div className="flex justify-end lg:col-span-2">
                <a
                  className={button}
                  data-reviewer-mts-payout={reviewing ? "" : undefined}
                  onClick={
                    reviewing
                      ? (event) => returnToMts(event, id, securityId)
                      : undefined
                  }
                  href={mtsHref(
                    `${reviewing ? "assets" : "payouts"}?${new URLSearchParams({
                      distribution: id,
                      securityId,
                      ...(guided && { guide: "wo404" }),
                      ...(reviewing && { guide: reviewerPayoutGuide }),
                    })}`,
                  )}
                >
                  {reviewing ? "MTS에서 입금 확인" : "MTS에서 분배 내역 확인"}
                </a>
              </div>
            )}
          </div>
        )}
      </QueryContent>
      {guided && <BrokerDemoGuide step="wo404" />}
    </Detail>
  );
}

export function DistributionScreen({ payout }: { payout: boolean }) {
  const workspace = useWorkspace();
  const reviewing =
    payout && workspace.params.get("guide") === reviewerPayoutGuide;
  const bundle = reviewing ? workspace.params.get("bundle") : null;
  const roundPrefix =
    bundle === "21" || bundle === "22" ? `ad${bundle}0007-` : null;
  const status = Object.hasOwn(rounds, workspace.status)
    ? (workspace.status as keyof typeof rounds)
    : undefined;
  const productName = workspace.params.get("productName") ?? "";
  const companyName = workspace.params.get("companyName") ?? "";
  const confirmedDate = workspace.params.get("confirmedDate") ?? "";
  const query = useQuery({
    queryKey: [
      ...operationKey,
      "rounds",
      workspace.page,
      status,
      productName,
      companyName,
      confirmedDate,
      roundPrefix,
    ],
    queryFn: async ({ signal }) => {
      const readPage = async (page: number, size: number) =>
        requireData(
          await brokerApi.GET("/api/v1/distributions", {
            params: {
              query: {
                page,
                size,
                status,
                productName: productName || undefined,
                companyName: companyName || undefined,
                confirmedDate: confirmedDate || undefined,
              },
            },
            signal,
          }),
        );
      if (!roundPrefix) return readPage(workspace.page, pageSize);

      const size = 100;
      const initial = await readPage(0, size);
      const matches = (initial.items ?? []).filter((item) =>
        item.roundId?.startsWith(roundPrefix),
      );
      for (
        let offset = size;
        offset < (initial.totalCount ?? 0);
        offset += size
      ) {
        const next = await readPage(offset / size, size);
        matches.push(
          ...(next.items ?? []).filter((item) =>
            item.roundId?.startsWith(roundPrefix),
          ),
        );
      }
      const offset = workspace.page * pageSize;
      return {
        ...initial,
        totalCount: matches.length,
        items: matches.slice(offset, offset + pageSize),
      };
    },
  });
  const readyRound =
    payout && workspace.params.get("guide") === "wo404"
      ? query.data?.items?.find(
          (item) => item.status === "CONFIRMED" && item.payoutRequestId,
        )
      : undefined;
  const selectedId = reviewing
    ? workspace.id
    : workspace.id ||
      readyRound?.roundId ||
      query.data?.items?.[0]?.roundId ||
      "";
  return (
    <Workspace
      title={payout ? "분배금 지급 관리" : "이익분배 정산 내역"}
      group="권리·사업관리"
      listTitle={payout ? "분배금 지급 목록" : "이익분배 정산 목록"}
      statuses={rounds}
      filters={
        <form
          key={[productName, companyName, confirmedDate].join("|")}
          className="grid gap-3 rounded-2xl border border-line bg-white p-4 sm:grid-cols-4"
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            workspace.update({
              productName: String(form.get("productName") ?? "").trim(),
              companyName: String(form.get("companyName") ?? "").trim(),
              confirmedDate: String(form.get("confirmedDate") ?? ""),
              page: "",
              id: "",
            });
          }}
        >
          <input
            aria-label="상품명"
            placeholder="상품명"
            name="productName"
            defaultValue={productName}
            className={inputClass}
          />
          <input
            aria-label="기업명"
            placeholder="기업명"
            name="companyName"
            defaultValue={companyName}
            className={inputClass}
          />
          <input
            aria-label="확정일"
            type="date"
            name="confirmedDate"
            defaultValue={confirmedDate}
            className={inputClass}
          />
          <button
            type="submit"
            className="rounded-lg bg-brand px-4 py-2 font-bold text-white"
          >
            검색
          </button>
        </form>
      }
      columns={[
        "회차",
        "상품명",
        "기업명",
        "기준일",
        payout ? "지급 대상" : "대상 권리자",
        payout ? "지급 예정액" : "총 분배 예정액",
        "지급 완료액",
        "미완료액",
        payout ? "지급상태" : "정산상태",
      ]}
      rows={(query.data?.items ?? []).flatMap((round) =>
        round.roundId
          ? [
              {
                id: round.roundId,
                cells: [
                  round.roundId,
                  round.productName,
                  round.companyName ?? "",
                  date(round.recordAt),
                  round.recipientCount,
                  won(round.totalPayableAmount),
                  won(round.totalPaidAmount),
                  won(round.outstandingAmount),
                  round.status && rounds[round.status],
                ],
              },
            ]
          : [],
      )}
      total={query.data?.totalCount ?? 0}
      {...queryProps(query)}
      workspace={workspace}
      selectedId={selectedId}
    >
      {selectedId && (
        <RoundDetails key={selectedId} id={selectedId} payout={payout} />
      )}
      {reviewing && (
        <ReviewerPayoutGuide key={selectedId} selected={Boolean(selectedId)} />
      )}
    </Workspace>
  );
}
