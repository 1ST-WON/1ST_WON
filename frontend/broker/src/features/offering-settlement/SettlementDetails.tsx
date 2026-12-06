import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
  publicationKey,
  type PublicationDetail,
} from "@/features/offering-documents/api";
import {
  OfferingFields,
  OfferingHistory,
  panelClass,
} from "@/features/offering-documents/components";
import { Badge } from "@/shared/ui/Badge";
import { WorkspaceTable, WorkspaceTabs } from "@/shared/ui/WorkspacePanels";
import { getIssuance, getManifest, getSubscriptions } from "./api";
import {
  label,
  securityType,
  stageStatus,
  stages,
  subscriptionAmount,
  time,
  units,
  won,
  type Stage,
} from "./model";
import { SettlementAction } from "./SettlementAction";

const following: Partial<Record<Stage, Stage>> = {
  subscription: "allocation",
  allocation: "payment",
  payment: "registration",
  registration: "issuance",
  issuance: "payout",
};

function Fields({
  title,
  rows,
}: {
  title: string;
  rows: Array<[string, ReactNode]>;
}) {
  return (
    <section className="space-y-2 rounded-xl border border-line bg-white px-5 py-4">
      <h3 className="text-lead font-bold">{title}</h3>
      <OfferingFields rows={rows.map(([key, value]) => [key, value ?? ""])} />
    </section>
  );
}

function Orders({
  data,
  mode,
}: {
  data: PublicationDetail;
  mode: "subscription" | "allocation" | "payment" | "refund";
}) {
  const [page, setPage] = useState(0);
  const id = data.offeringId ?? "";
  const orders = useQuery({
    queryKey: [...publicationKey, "subscriptions", id, page],
    queryFn: ({ signal }) => getSubscriptions(id, page, signal),
    enabled: Boolean(id),
  });
  if (orders.isPending)
    return <p role="status">청약 내역을 불러오는 중입니다.</p>;
  if (orders.error) return <p role="alert">{orders.error.message}</p>;
  if (!orders.data) return null;

  const columns = {
    subscription: [
      "청약번호",
      "투자자",
      "청약 좌수",
      "청약금액",
      "최초 접수",
      "상태",
    ],
    allocation: [
      "청약번호",
      "투자자",
      "신청 좌수",
      "배정 좌수",
      "납입금액",
      "환불금액",
    ],
    payment: ["청약번호", "투자자", "배정 좌수", "납입금액", "납입 상태"],
    refund: ["청약번호", "투자자", "환불금액", "상태", "환불 일시"],
  } as const;
  return (
    <>
      <WorkspaceTable
        columns={[...columns[mode]]}
        rows={orders.data.items.map((item) => ({
          id: item.subscriptionId,
          cells:
            mode === "subscription"
              ? [
                  item.subscriptionId,
                  "",
                  units(item.quantity),
                  subscriptionAmount(data, item.quantity),
                  "",
                  label(item.status),
                ]
              : mode === "allocation"
                ? [item.subscriptionId, "", units(item.quantity), "", "", ""]
                : [item.subscriptionId, "", "", "", ""],
        }))}
      />
      <div className="flex items-center gap-3">
        <button
          type="button"
          disabled={page === 0}
          onClick={() => setPage(page - 1)}
        >
          이전
        </button>
        <span>{page + 1} 페이지</span>
        <button
          type="button"
          disabled={(page + 1) * 20 >= orders.data.totalCount}
          onClick={() => setPage(page + 1)}
        >
          다음
        </button>
      </div>
    </>
  );
}

function Manifest({ issuanceId }: { issuanceId: string }) {
  const manifest = useQuery({
    queryKey: [...publicationKey, "manifest", issuanceId],
    queryFn: ({ signal }) => getManifest(issuanceId, signal),
  });
  if (manifest.isPending)
    return <p role="status">발행 명세를 불러오는 중입니다.</p>;
  if (manifest.error) return <p role="alert">{manifest.error.message}</p>;
  if (!manifest.data) return null;
  const { allocationHash, approvedTotal, workKey } = manifest.data;
  return (
    <>
      <Fields
        title="승인용 발행 명세"
        rows={[
          ["발행 작업 키", workKey],
          ["명세 해시", allocationHash],
          ["승인 총좌수", units(approvedTotal)],
        ]}
      />
      <a
        className="text-brand underline"
        download={`issuance-${issuanceId}.json`}
        href={`data:application/json;charset=utf-8,${encodeURIComponent(JSON.stringify(manifest.data, null, 2))}`}
      >
        전체 발행 명세 내려받기
      </a>
    </>
  );
}

export function SettlementDetails({
  stage,
  data,
}: {
  stage: Stage;
  data: PublicationDetail;
}) {
  const progress = data.settlement;
  const issuanceId =
    stage === "issuance" ? progress?.issuance?.issuanceId : undefined;
  const issuance = useQuery({
    queryKey: [...publicationKey, "issuance", issuanceId],
    queryFn: ({ signal }) => getIssuance(issuanceId ?? "", signal),
    enabled: Boolean(issuanceId),
    refetchInterval:
      progress?.issuance?.status === "PROCESSING" ||
      progress?.issuance?.status === "RECONCILING"
        ? 5000
        : false,
  });
  const id = data.offeringId ?? "";
  const next = following[stage];
  const base = (
    <Fields
      title="상품 기본정보"
      rows={[
        ["상품번호", id],
        ["상품명", data.title],
        ["기업명", data.companyName],
        ["증권 유형", securityType(data)],
        ["공모 모집금액", won(data.offeringAmount)],
        ["목표 좌수", units(data.targetQuantity)],
      ]}
    />
  );
  const subscription = (
    <Fields
      title="청약 현황 요약"
      rows={[
        ["청약 건수", progress?.subscriptionCount],
        ["총 신청 좌수", units(progress?.requestedQuantity)],
        [
          "누적 청약금액",
          subscriptionAmount(data, progress?.requestedQuantity),
        ],
        ["청약 시작", time(data.opensAt)],
        ["청약 마감", time(data.closesAt)],
        ["청약 상태", label(progress?.subscriptionStatus)],
      ]}
    />
  );
  const history = data.history?.length ? (
    <OfferingHistory history={data.history} />
  ) : null;
  const allocation = progress?.allocation;
  const payment = progress?.payment;
  const registration = progress?.registration;
  const payout = progress?.payout;
  const issue = progress?.issuance;
  const tabs: Record<
    Exclude<Stage, "registration">,
    { label: string; content: ReactNode }[]
  > = {
    subscription: [
      { label: "기본 정보", content: base },
      { label: "청약 현황", content: subscription },
      {
        label: "청약자 현황",
        content: <Orders data={data} mode="subscription" />,
      },
      {
        label: "마감 처리",
        content: (
          <>
            {subscription}
            <button
              type="button"
              className="mt-4 rounded-md border border-line px-4 py-2 text-muted"
              disabled
            >
              청약 마감
            </button>
          </>
        ),
      },
      { label: "처리 이력", content: history },
    ],
    allocation: [
      { label: "기본정보", content: base },
      { label: "청약 결과 요약", content: subscription },
      {
        label: "배정 결과",
        content: (
          <Fields
            title="배정 결과"
            rows={[
              ["배정 실행 ID", allocation?.allocationRunId],
              ["유효 청약 좌수", units(allocation?.validQuantity)],
              ["배정 좌수", units(allocation?.allocatedTotal)],
              ["배정 상태", label(allocation?.status)],
            ]}
          />
        ),
      },
      {
        label: "투자자별 배정 결과",
        content: <Orders data={data} mode="allocation" />,
      },
    ],
    payment: [
      { label: "기본정보", content: base },
      {
        label: "납입 현황",
        content: (
          <>
            <Fields
              title="납입 현황"
              rows={[
                ["납입 대사 ID", payment?.settlementId],
                ["유효 납입 좌수", units(payment?.validPaidQuantity)],
                [
                  "납입금액",
                  subscriptionAmount(data, payment?.validPaidQuantity),
                ],
                ["처리 상태", label(payment?.status)],
              ]}
            />
            <Orders data={data} mode="payment" />
          </>
        ),
      },
      {
        label: "환불 현황",
        content: (
          <>
            <Fields
              title="환불 현황"
              rows={[["환불금액", won(payment?.refundedAmount)]]}
            />
            <Orders data={data} mode="refund" />
          </>
        ),
      },
      {
        label: "발행 명세",
        content: (
          <Fields
            title="발행 명세"
            rows={[
              ["유효 납입 좌수", units(payment?.validPaidQuantity)],
              ["전자등록 ID", registration?.registrationId],
              ["발행 작업 ID", issue?.issuanceId],
            ]}
          />
        ),
      },
      { label: "처리 이력", content: history },
    ],
    issuance: [
      {
        label: "발행 정보",
        content: (
          <Fields
            title="발행 정보"
            rows={[
              ["종목 ID", progress?.securityId],
              ["발행 작업 ID", issue?.issuanceId],
              ["발행 상태", label(issue?.status)],
              ["처리 단계", issuance.data?.phase],
              ["예정 발행 좌수", units(issuance.data?.approvedTotal)],
              ["발행 일시", time(issue?.issuedAt)],
            ]}
          />
        ),
      },
      {
        label: "Owner 승인",
        content: issuanceId ? <Manifest issuanceId={issuanceId} /> : null,
      },
      {
        label: "고객계좌부",
        content: (
          <Fields
            title="고객계좌부"
            rows={[["반영 상태", label(issue?.ledgerStatus)]]}
          />
        ),
      },
      {
        label: "발행 로그",
        content: (
          <Fields
            title="발행 로그"
            rows={[
              ["Operation ID", issuance.data?.operationIds?.join(", ")],
              ["발행 일시", time(issue?.issuedAt)],
            ]}
          />
        ),
      },
      {
        label: "대사 결과",
        content: (
          <Fields
            title="대사 결과"
            rows={[
              ["고객계좌부 상태", label(issue?.ledgerStatus)],
              ["대사 시각", time(issue?.reconciledAt)],
            ]}
          />
        ),
      },
    ],
    payout: [
      { label: "기본정보", content: base },
      {
        label: "지급 정보",
        content: (
          <Fields
            title="지급 금액"
            rows={[
              ["조달금액", won(payout?.grossAmount)],
              ["수수료", won(payout?.feeAmount)],
              ["지급금액", won(payout?.paidAmount)],
              ["지급 상태", label(payout?.status)],
              ["지급 예정일", ""],
            ]}
          />
        ),
      },
      {
        label: "지급 이력",
        content: (
          <Fields
            title="지급 이력"
            rows={[
              ["지급 작업 ID", payout?.fundingPayoutId],
              ["지급 상태", label(payout?.status)],
            ]}
          />
        ),
      },
      { label: "첨부파일", content: null },
    ],
  };

  return (
    <section className={panelClass} aria-label={`${stages[stage].title} 상세`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-2">
          <h2 className="text-title-lg font-bold">{data.title ?? id}</h2>
          {stageStatus(stage, progress) && (
            <Badge>{label(stageStatus(stage, progress))}</Badge>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <SettlementAction stage={stage} data={data} />
          {next && (
            <Link
              className="text-brand underline"
              to={`${stages[next].path}?id=${encodeURIComponent(id)}#detail`}
            >
              {stages[next].title}
            </Link>
          )}
        </div>
      </div>
      {issuance.error && <p role="alert">{issuance.error.message}</p>}
      {stage === "registration" ? (
        <div className="grid gap-4 xl:grid-cols-3">
          {base}
          <Fields
            title="신고 및 등록 정보"
            rows={[
              ["전자등록 ID", registration?.registrationId],
              ["전자등록번호", progress?.registrationReference],
              ["등록 상태", label(registration?.status)],
              ["신청 좌수", units(payment?.validPaidQuantity)],
              ["승인 좌수", units(registration?.approvedQuantity)],
            ]}
          />
          <section className="space-y-2 rounded-xl border border-line bg-white px-5 py-4">
            <h3 className="text-lead font-bold">진행 이력</h3>
            {history}
          </section>
        </div>
      ) : (
        <WorkspaceTabs tabs={tabs[stage]} />
      )}
    </section>
  );
}
