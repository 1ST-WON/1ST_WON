import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Badge } from "@/shared/ui/Badge";
import {
  WorkspaceStatusTabs,
  WorkspaceTable,
  WorkspaceTabs,
} from "@/shared/ui/WorkspacePanels";
import {
  getPublication,
  publicationKey,
} from "@/features/offering-documents/api";
import { PageHeader } from "@/shared/ui/PageHeader";
import { amountForUnits, formatUnits, formatWon } from "@/shared/lib/money";
import {
  formatTime,
  OfferingFields,
  panelClass,
  PdfDownload,
} from "@/features/offering-documents/components";
import {
  pageSize,
  useOfferingSelection,
} from "@/features/offering-documents/hooks";
import {
  getApplication,
  getContractPdf,
  getContractVersions,
  type ContractVersions,
  listApplicationsForWorkflow,
  workflowKey,
} from "./api";
import { ContractForm, OfferingForm } from "./WorkflowForms";

const statusLabels = {
  PROPOSED: "기업 동의 대기",
  ACCEPTED: "체결 완료",
  SUPERSEDED: "이전 버전",
  REJECTED: "기업 거절",
};

const contractColumns = [
  "계약번호",
  "사업명",
  "기업명",
  "계약 유형",
  "계약금액",
  "수익배분 비율",
  "계약일",
  "계약 상태",
  "다음 업무",
];
const offeringColumns = [
  "상품번호",
  "상품명",
  "기업명",
  "증권 유형",
  "심사 승인 조달금액",
  "조건 상태",
  "담당자",
];

export function WorkflowWorkspace({ mode }: { mode: "contract" | "offering" }) {
  const {
    id: requestedId,
    page,
    status,
    update,
  } = useOfferingSelection(["APPROVED", "CANCELLED"] as const);
  const selectedStatus =
    mode === "contract" ? (status ?? "APPROVED") : "APPROVED";
  const list = useQuery({
    queryKey: [...workflowKey, "list", selectedStatus, page],
    queryFn: ({ signal }) =>
      listApplicationsForWorkflow(selectedStatus, page, signal),
  });
  const id = requestedId || list.data?.items[0]?.applicationId || "";
  const application = useQuery({
    queryKey: [...workflowKey, "application", id],
    queryFn: ({ signal }) => getApplication(id, false, signal),
    enabled: Boolean(id),
  });
  const versions = useQuery({
    queryKey: [...workflowKey, "versions", id],
    queryFn: ({ signal }) => getContractVersions(id, signal),
    enabled: Boolean(id),
    refetchInterval: ({ state }) =>
      !state.error && state.data?.items[0]?.status === "PROPOSED"
        ? 5000
        : false,
  });
  const request = application.data;
  const project = request?.project;
  const offeringId = request?.offeringId ?? "";
  const offering = useQuery({
    queryKey: [...publicationKey, "detail", offeringId],
    queryFn: ({ signal }) => getPublication(offeringId, signal),
    enabled: mode === "offering" && Boolean(offeringId),
  });
  const contracts = versions.data;
  const title = mode === "contract" ? "투자계약 관리" : "발행·공모 조건 관리";

  return (
    <>
      <PageHeader
        title={title}
        breadcrumbs={[{ label: "발행·공모" }, { label: title }]}
      />
      {mode === "contract" && (
        <WorkspaceStatusTabs
          labels={{ APPROVED: "승인", CANCELLED: "취소" }}
          value={selectedStatus ?? "APPROVED"}
          includeAll={false}
          onChange={(value) => update("status", value)}
        />
      )}
      <div className="space-y-5">
        <section className={panelClass}>
          <h2 className="font-bold">
            {mode === "contract" ? "투자계약 목록" : "발행·공모 조건 목록"}
          </h2>
          {list.isPending && (
            <p role="status">발행 신청을 불러오는 중입니다.</p>
          )}
          {list.error && <p role="alert">{list.error.message}</p>}
          {list.data && !list.error && (
            <>
              <WorkspaceTable
                columns={
                  mode === "contract" ? contractColumns : offeringColumns
                }
                className={
                  mode === "contract" ? "min-w-[1080px]" : "min-w-[960px]"
                }
                selectedId={id}
                rows={list.data.items.map((item) => ({
                  id: item.applicationId,
                  cells:
                    mode === "contract"
                      ? [
                          item.currentContract?.contractId ??
                            `신청 ${item.applicationId}`,
                          list.data?.projectNames?.[item.projectId]
                            ?.projectName ?? "",
                          list.data?.projectNames?.[item.projectId]
                            ?.companyName ?? "",
                          "",
                          "",
                          "",
                          formatTime(item.currentContract?.acceptedAt) ?? "",
                          item.currentContract ? (
                            <Badge>
                              {statusLabels[item.currentContract.status]}
                            </Badge>
                          ) : (
                            ""
                          ),
                          item.currentContract?.status === "ACCEPTED" &&
                          !item.offeringId
                            ? "공모 조건 확정"
                            : "",
                        ]
                      : [
                          item.offeringId ?? `신청 ${item.applicationId}`,
                          item.offeringTitle ?? "",
                          list.data?.projectNames?.[item.projectId]
                            ?.companyName ?? "",
                          "",
                          "",
                          <Badge>
                            {item.offeringId ? "조건 확정" : "조건 검토 중"}
                          </Badge>,
                          "",
                        ],
                }))}
                onSelect={(id) => update("id", id)}
              />
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  disabled={page === 0}
                  onClick={() => update("page", String(page))}
                >
                  이전
                </button>
                <span>{page + 1} 페이지</span>
                <button
                  type="button"
                  disabled={(page + 1) * pageSize >= list.data.totalCount}
                  onClick={() => update("page", String(page + 2))}
                >
                  다음
                </button>
              </div>
            </>
          )}
        </section>
        <section className={panelClass}>
          <h2 className="font-bold">
            {mode === "contract" ? "투자계약 상세" : "조건 상세"}
          </h2>
          {!id && <p>목록에서 신청을 선택해 주세요.</p>}
          {id && application.isPending && (
            <p role="status">신청 상세를 불러오는 중입니다.</p>
          )}
          {application.error && <p role="alert">{application.error.message}</p>}
          {request && !application.error && (
            <>
              <OfferingFields
                rows={[
                  ["신청 ID", request.applicationId],
                  ["사업 ID", request.projectId],
                  ["희망 좌수", formatUnits(request.desiredQuantity)],
                  ["희망 1좌 금액", formatWon(request.desiredUnitPrice)],
                  [
                    "희망 모집금액",
                    formatWon(
                      amountForUnits(
                        request.desiredQuantity,
                        request.desiredUnitPrice,
                      ),
                    ),
                  ],
                  ["공모 희망 시작", formatTime(request.desiredOpensAt)],
                  ["공모 희망 종료", formatTime(request.desiredClosesAt)],
                  [
                    "희망 최소 성립 비율",
                    request.desiredMinSuccessRateBps === null
                      ? null
                      : `${request.desiredMinSuccessRateBps / 100}%`,
                  ],
                  ["신청 사유", request.applicationReason],
                ]}
              />
              <OfferingFields
                rows={[
                  ["기업명", project?.companyName ?? ""],
                  ["사업명", project?.name ?? ""],
                  ["사업 요약", project?.summary ?? ""],
                  ["자금 사용 목적", project?.fundingPurpose ?? ""],
                  ["총사업비", project ? formatWon(project.businessCost) : ""],
                ]}
              />
            </>
          )}
          {versions.error && <p role="alert">{versions.error.message}</p>}
          {request && contracts && !application.error && !versions.error && (
            <section className="space-y-3 border-t border-line pt-4">
              {mode === "contract" ? (
                <WorkspaceTabs
                  key={id}
                  tabs={[
                    {
                      label: "계약 조건",
                      content: (
                        <OfferingFields
                          rows={[
                            ["현재 버전", contracts.items[0]?.version],
                            [
                              "계약 상태",
                              contracts.items[0]
                                ? statusLabels[contracts.items[0].status]
                                : null,
                            ],
                            ["계약 조건 본문", contracts.items[0]?.terms ?? ""],
                          ]}
                        />
                      ),
                    },
                    {
                      label: "계약서",
                      content: (
                        <ContractFiles id={id} contracts={contracts.items} />
                      ),
                    },
                    {
                      label: "검토 이력",
                      content: (
                        <OfferingFields
                          rows={[
                            ["신청 접수", formatTime(request.requestedAt)],
                            ["신청 결정", formatTime(request.decidedAt)],
                            ["결정 사유", request.decisionReason],
                            ["직원 메모", ""],
                            [
                              "기업 계약 동의",
                              formatTime(contracts.items[0]?.acceptedAt),
                            ],
                          ]}
                        />
                      ),
                    },
                    {
                      label: "변경 이력",
                      content: (
                        <ContractFiles id={id} contracts={contracts.items} />
                      ),
                    },
                  ]}
                />
              ) : (
                <WorkspaceTabs
                  key={id}
                  tabs={[
                    {
                      label: "발행 조건",
                      content: (
                        <OfferingFields
                          rows={[
                            [
                              "확정 목표 발행 좌수",
                              offering.data
                                ? formatUnits(offering.data.targetQuantity)
                                : null,
                            ],
                            [
                              "확정 1좌 금액",
                              offering.data
                                ? formatWon(offering.data.unitPrice)
                                : null,
                            ],
                            [
                              "확정 모집금액",
                              offering.data?.offeringAmount
                                ? formatWon(offering.data.offeringAmount)
                                : null,
                            ],
                            ["청약 시작", formatTime(offering.data?.opensAt)],
                            ["청약 마감", formatTime(offering.data?.closesAt)],
                          ]}
                        />
                      ),
                    },
                    {
                      label: "공모 한도",
                      content: (
                        <OfferingFields
                          rows={[
                            [
                              "개인 청약 한도",
                              offering.data
                                ? formatUnits(offering.data.subscriptionLimit)
                                : null,
                            ],
                            [
                              "증거금률",
                              offering.data
                                ? `${offering.data.marginRateBps / 100}%`
                                : null,
                            ],
                          ]}
                        />
                      ),
                    },
                    {
                      label: "투자자 권리",
                      content: (
                        <Link
                          className="text-brand underline"
                          to={`/contracts?id=${encodeURIComponent(id)}`}
                        >
                          투자계약서 확인
                        </Link>
                      ),
                    },
                    {
                      label: "수수료",
                      content: (
                        <OfferingFields rows={[["발행 주선 수수료", ""]]} />
                      ),
                    },
                    {
                      label: "검토 이력",
                      content: (
                        <OfferingFields
                          rows={[
                            ["발행 신청 결정", formatTime(request.decidedAt)],
                            [
                              "기업 계약 동의",
                              formatTime(contracts.items[0]?.acceptedAt),
                            ],
                            ["확정 공모 ID", request.offeringId],
                          ]}
                        />
                      ),
                    },
                  ]}
                />
              )}
              {offering.error && <p role="alert">{offering.error.message}</p>}
              {mode === "contract" ? (
                <>
                  <ContractForm
                    key={id}
                    id={id}
                    version={
                      contracts.items.length
                        ? contracts.items[0].version + 1
                        : 0
                    }
                    available={Boolean(
                      contracts._links.upload && contracts._links.propose,
                    )}
                  />
                  {contracts._links.createOffering && (
                    <Link
                      className="text-brand underline"
                      to={`/products?id=${encodeURIComponent(id)}`}
                    >
                      공모 조건으로 이동
                    </Link>
                  )}
                </>
              ) : (
                <>
                  {!contracts._links.createOffering && !request.offeringId && (
                    <p>
                      기업이 최신 계약에 동의하면 공모 조건을 확정할 수
                      있습니다.
                    </p>
                  )}
                  <OfferingForm
                    key={id}
                    request={request}
                    title={project?.name}
                    available={Boolean(contracts._links.createOffering)}
                  />
                </>
              )}
            </section>
          )}
        </section>
      </div>
    </>
  );
}

function ContractFiles({
  id,
  contracts,
}: {
  id: string;
  contracts: ContractVersions["items"];
}) {
  if (!contracts.length) return <p>제안된 투자계약이 없습니다.</p>;
  return (
    <WorkspaceTable
      columns={["버전", "상태", "기업 동의", "계약서"]}
      rows={contracts.map((contract) => ({
        id: contract.contractId,
        cells: [
          `v${contract.version}`,
          <Badge>{statusLabels[contract.status]}</Badge>,
          formatTime(contract.acceptedAt),
          contract.pdfAvailable ? (
            <PdfDownload
              label="계약서 PDF"
              filename={`contract-v${contract.version}.pdf`}
              load={() => getContractPdf(id, contract.contractId)}
            />
          ) : (
            "파일 연결 없음"
          ),
        ],
      }))}
    />
  );
}
