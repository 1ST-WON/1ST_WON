import { formatWon } from "@/shared/lib/money";
import {
  useFundingSettlement,
  useOffering,
  useUploadedDocs,
  useReviews,
} from "../api";
import { useRequestReview } from "../actions";
import { DocTable, DocUpload } from "../components/DocUpload";
import { Badge, Callout, Card, Empty, ErrorNote, Kv } from "../components/ui";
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
const ALLOCATED = ["ALLOCATED", "COMPLETED"];

export function Stepper({ done }: { done: boolean[] }) {
  const now = done.indexOf(false);
  return (
    <div className="pg-stepper">
      {STEP_NAMES.map((name, index) => (
        <div
          key={name}
          className={`pg-step ${done[index] ? "done" : index === now ? "now" : ""}`}
        >
          <i>{done[index] ? "✓" : index + 1}</i>
          {name}
        </div>
      ))}
    </div>
  );
}

export default function OverviewTab({ projectId, project }: TabProps) {
  const offering = useOffering(project.offeringId);
  const funding = useFundingSettlement(project.securityId);
  const reviews = useReviews(projectId);
  const { docs, add } = useUploadedDocs(projectId);
  const requestReview = useRequestReview(projectId);

  const hasOffering = Boolean(project.offeringId);
  const done = [
    true,
    REVIEW_PASSED.includes(project.status),
    hasOffering,
    hasOffering,
    ALLOCATED.includes(offering.data?.status ?? ""),
    funding.data?.status === "PAID",
  ];
  const draft = project.status === "DRAFT";
  const ready = docs.some((doc) => doc.documentType === "BUSINESS_PLAN");
  const latestReview = reviews.data?.items[0];

  return (
    <>
      <Card title="진행 현황">
        <Stepper done={done} />
        {done[5] && (
          <Callout>
            발행이 완료되었어요. 이후 운영 단계(실적·분배·종료)는 사이드바에서
            확인해 주세요.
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
          {docs.length ? (
            <DocTable docs={docs} />
          ) : (
            <Empty title="이 화면에서 첨부한 서류가 없어요">
              사업계획서는 필수예요.
            </Empty>
          )}
          {draft ? (
            <>
              <DocUpload projectId={projectId} onUploaded={add} />
              <div className="pg-check">
                <div style={{ flex: 1 }}>
                  <b>사업 심사 신청</b>
                  <div className="pg-muted" style={{ fontSize: "0.88rem" }}>
                    {ready
                      ? "필수 서류가 모두 첨부되었어요."
                      : "사업계획서를 첨부하면 신청할 수 있어요."}
                  </div>
                </div>
                <button
                  className="pg-btn primary"
                  type="button"
                  disabled={!ready || requestReview.isPending}
                  onClick={() =>
                    requestReview.mutate(docs.map((doc) => doc.documentId))
                  }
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
