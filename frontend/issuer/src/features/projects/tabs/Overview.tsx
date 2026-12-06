import { formatWon } from "@/shared/lib/money";
import {
  useContract,
  useFundingSettlement,
  useOffering,
  useProjectDocuments,
  useReviews,
  type ProjectDocument,
} from "../api";
import { useRequestReview } from "../actions";
import { DocUpload, ProjectDocTable } from "../components/DocUpload";
import {
  Badge,
  Callout,
  Card,
  Empty,
  ErrorNote,
  Kv,
  Stepper,
} from "../components/ui";
import { Link } from "react-router-dom";
import { PROJECT_STATUS } from "../labels";
import type { TabProps } from "./types";

const STEP_NAMES = [
  "사업 등록",
  "심사",
  "발행 신청",
  "계약 체결",
  "공모",
  "발행·조달금",
];
const REVIEW_PASSED = ["APPROVED", "IN_PROGRESS", "COMPLETED"];
const OFFERING_DONE = ["ALLOCATED", "PAYMENT_CONFIRMED", "COMPLETED"];

// 공모가 열렸다면 그 앞 단계(발행 신청·계약)는 끝난 것이다. 계약 조회가 404(아직 없음)여도 공모가 있으면 완료로 본다.
export function progressDone({
  project,
  contractStatus,
  offeringStatus,
  fundingStatus,
}: {
  project: Pick<
    TabProps["project"],
    "status" | "offeringId" | "issuanceApplicationId"
  >;
  contractStatus: string | undefined;
  offeringStatus: string | undefined;
  fundingStatus: string | undefined;
}) {
  const hasOffering = Boolean(project.offeringId);
  return [
    true,
    REVIEW_PASSED.includes(project.status) || hasOffering,
    Boolean(project.issuanceApplicationId) || hasOffering,
    contractStatus === "ACCEPTED" || hasOffering,
    OFFERING_DONE.includes(offeringStatus ?? ""),
    fundingStatus === "PAID",
  ];
}

// 같은 종류를 여러 번 올렸으면 심사에는 가장 높은 버전만 낸다.
function latestPerType(docs: ProjectDocument[]) {
  const latest = new Map<string, ProjectDocument>();
  for (const doc of docs) {
    const kept = latest.get(doc.documentType);
    if (!kept || doc.version > kept.version) latest.set(doc.documentType, doc);
  }
  return [...latest.values()].map((doc) => doc.documentId);
}

export default function OverviewTab({ projectId, project }: TabProps) {
  const offering = useOffering(project.offeringId);
  const funding = useFundingSettlement(project.securityId);
  const reviews = useReviews(projectId);
  const documents = useProjectDocuments(projectId);
  const contract = useContract(
    projectId,
    Boolean(project.issuanceApplicationId) && !project.offeringId,
  );
  const requestReview = useRequestReview(projectId);

  const done = progressDone({
    project,
    contractStatus: contract.data?.status,
    offeringStatus: offering.data?.status,
    fundingStatus: funding.data?.status,
  });
  const docs = documents.data ?? [];
  const draft = project.status === "DRAFT";
  const ready = docs.length > 0;
  const latestReview = reviews.data?.items[0];

  return (
    <>
      <Card title="진행 현황">
        <Stepper names={STEP_NAMES} done={done} />
        {done[5] && (
          <Callout>
            발행이 완료되었어요. 이후 운영 단계(실적·분배·종료)는{" "}
            <Link to="/">홈의 진행 중인 사업</Link>에서 확인해 주세요.
          </Callout>
        )}
      </Card>
      <div className="pg-grid2">
        <Card
          title="사업 정보"
          badge={
            <Badge tone={PROJECT_STATUS[project.status].tone}>
              {PROJECT_STATUS[project.status].label}
            </Badge>
          }
        >
          <Kv
            rows={[
              ["사업 내용", project.summary],
              ["자금 사용 목적", project.fundingPurpose],
              ["총사업비", formatWon(project.businessCost)],
            ]}
          />
          <p className="pg-hint">
            희망 조건이에요. 확정 조건은 증권사가 정해요.
          </p>
        </Card>
        <Card
          title="증빙서류"
          badge={
            draft ? (
              <Badge tone="warn">제출 전</Badge>
            ) : (
              <Badge tone="ok">제출됨</Badge>
            )
          }
        >
          {documents.isError ? (
            <ErrorNote error={documents.error} />
          ) : docs.length ? (
            <ProjectDocTable docs={docs} />
          ) : (
            <Empty
              title={
                documents.isPending
                  ? "서류 목록을 불러오고 있어요"
                  : "첨부한 서류가 없어요"
              }
            >
              증빙을 하나 이상 첨부해 주세요.
            </Empty>
          )}
          {draft ? (
            <>
              <DocUpload projectId={projectId} />
              <div className="pg-check">
                <div style={{ flex: 1 }}>
                  <b>사업 심사 신청</b>
                  <div className="pg-muted" style={{ fontSize: "0.88rem" }}>
                    {ready
                      ? "필수 서류가 모두 첨부되었어요."
                      : "증빙을 첨부하면 신청할 수 있어요."}
                  </div>
                </div>
                <button
                  className="pg-btn primary"
                  type="button"
                  disabled={!ready || requestReview.isPending}
                  onClick={() => requestReview.mutate(latestPerType(docs))}
                >
                  {requestReview.isPending ? "신청 중…" : "심사 신청"}
                </button>
              </div>
              {requestReview.isError && (
                <ErrorNote error={requestReview.error} />
              )}
            </>
          ) : (
            <>
              <Callout>심사를 신청했어요.</Callout>
              {latestReview?.status === "REJECTED" && (
                <Callout tone="red">
                  <b>심사가 반려되었어요.</b> 사유 확인과 재신청은{" "}
                  <Link to={`/projects/${projectId}/review`}>심사 탭</Link>에서
                  진행해 주세요.
                </Callout>
              )}
              {latestReview?.status === "SUPPLEMENT_REQUIRED" && (
                <Callout tone="warn">
                  <b>증권사가 보완 자료를 요청했어요.</b> 사유 확인과 자료
                  제출은{" "}
                  <Link to={`/projects/${projectId}/review`}>심사 탭</Link>에서
                  진행해 주세요.
                </Callout>
              )}
            </>
          )}
        </Card>
      </div>
    </>
  );
}
