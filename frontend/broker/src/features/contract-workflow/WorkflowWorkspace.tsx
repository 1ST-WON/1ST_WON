import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Badge } from "@/shared/ui/Badge";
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
  listApplicationsForWorkflow,
  workflowKey,
} from "./api";
import { ContractForm, OfferingForm } from "./WorkflowForms";

const statusLabels = {
  PROPOSED: "기업 동의 대기",
  ACCEPTED: "계약 동의 완료",
  SUPERSEDED: "이전 버전",
  REJECTED: "기업 거절",
};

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
  const project = useQuery({
    queryKey: [...workflowKey, "project", id],
    queryFn: ({ signal }) => getApplication(id, true, signal),
    enabled: Boolean(application.data && !application.error),
    select: (result) => result.project,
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
  const contracts = versions.data;
  const title = mode === "contract" ? "투자계약 관리" : "발행·공모 조건 관리";

  return (
    <>
      <PageHeader
        title={title}
        breadcrumbs={[{ label: "발행·공모" }, { label: title }]}
      />
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(380px,0.85fr)_minmax(0,2fr)]">
        <section className={panelClass}>
          <h2 className="font-bold">발행 신청 목록</h2>
          {mode === "contract" && (
            <label className="block">
              신청 상태
              <select
                className="ml-2 rounded border border-line p-1"
                value={selectedStatus}
                onChange={(event) => update("status", event.target.value)}
              >
                <option value="APPROVED">승인</option>
                <option value="CANCELLED">취소</option>
              </select>
            </label>
          )}
          {list.isPending && (
            <p role="status">발행 신청을 불러오는 중입니다.</p>
          )}
          {list.error && <p role="alert">{list.error.message}</p>}
          {list.data && !list.error && (
            <>
              {!list.data.items?.length && <p>조회할 발행 신청이 없습니다.</p>}
              <ul className="divide-y divide-line">
                {list.data.items?.map(({ applicationId, projectId }) => (
                  <li key={applicationId}>
                    <button
                      type="button"
                      aria-pressed={id === applicationId}
                      onClick={() => update("id", applicationId)}
                      className="w-full break-all py-3 text-left text-brand"
                    >
                      {projectId}
                    </button>
                  </li>
                ))}
              </ul>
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
          <h2 className="font-bold">발행 신청 상세</h2>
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
              {project.isPending && (
                <p role="status">Issuer의 사업 정보를 불러오는 중입니다.</p>
              )}
              {project.error && (
                <p role="alert">
                  Issuer 사업 정보 조회 실패 · {project.error.message}
                </p>
              )}
              {project.data && (
                <OfferingFields
                  rows={[
                    ["기업명", project.data.companyName],
                    ["사업명", project.data.name],
                    ["사업 요약", project.data.summary],
                    ["자금 사용 목적", project.data.fundingPurpose],
                    ["총사업비", formatWon(project.data.businessCost)],
                  ]}
                />
              )}
            </>
          )}
          {versions.error && <p role="alert">{versions.error.message}</p>}
          {request && contracts && !application.error && !versions.error && (
            <section className="space-y-3 border-t border-line pt-4">
              <h3 className="font-bold">계약 버전</h3>
              {!contracts.items.length && <p>제안된 투자계약이 없습니다.</p>}
              <ul className="space-y-2">
                {contracts.items.map((contract) => (
                  <li
                    key={contract.contractId}
                    className="flex flex-wrap items-center gap-2"
                  >
                    <strong>v{contract.version}</strong>
                    <Badge>{statusLabels[contract.status]}</Badge>
                    {contract.acceptedAt && (
                      <span>{formatTime(contract.acceptedAt)}</span>
                    )}
                    {contract.pdfAvailable && (
                      <PdfDownload
                        label="계약서 PDF"
                        filename={`contract-v${contract.version}.pdf`}
                        load={() => getContractPdf(id, contract.contractId)}
                      />
                    )}
                  </li>
                ))}
              </ul>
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
                    title={project.data?.name}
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
