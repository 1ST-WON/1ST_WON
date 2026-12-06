import { useQueryClient } from "@tanstack/react-query";
import {
  isSameIssuerSession,
  type IssuerSessionContext,
} from "@/shared/api/sessionGuard";
import { formatWon } from "@/shared/lib/money";
import {
  fetchReviews,
  useReviews,
  useUploadedDocs,
  useValuations,
} from "../api";
import { useRequestReview, useSubmitSupplement } from "../actions";
import { DocTable, DocUpload } from "../components/DocUpload";
import {
  Badge,
  Callout,
  Card,
  Empty,
  ErrorNote,
  Kv,
  Loaded,
} from "../components/ui";
import { dateTime, REVIEW_STATUS, statusLabel } from "../labels";
import { useSettle } from "../settle";
import type { TabProps } from "./types";

type Review = NonNullable<
  ReturnType<typeof useReviews>["data"]
>["items"][number];

const DECIDED = new Set<string>([
  "SUPPLEMENT_REQUIRED",
  "APPROVED",
  "REJECTED",
]);
const AWAITING_REVIEW = new Set<string>(["SUBMITTED", "UNDER_REVIEW"]);

// 재신청·보완 제출은 Issuer에 바로 SUBMITTED로 남고 Broker 심사 목록에는 편지가 도착해야 바뀐다.
// 그 사이 최신 심사가 이미 결정된 옛 심사라면 그 결과 대신 "전달 중"을 보여 준다.
function isInTransit(projectStatus: string, latest: Review | undefined) {
  return (
    latest !== undefined &&
    AWAITING_REVIEW.has(projectStatus) &&
    DECIDED.has(latest.status)
  );
}

export default function ReviewTab({ projectId, project }: TabProps) {
  const reviews = useReviews(projectId);
  const latest = reviews.data?.items[0];
  const valuations = useValuations(projectId, latest?.status === "APPROVED");
  const { docs, add } = useUploadedDocs(projectId);
  const supplement = useSubmitSupplement(projectId);
  const reapply = useRequestReview(projectId);
  const client = useQueryClient();
  const settle = useSettle();
  // 보완 요청·반려 같은 행동 조건은 사업 상태에도 걸려 있어 심사 목록과 사업 상세를 함께 다시 받는다.
  const refresh = () =>
    void Promise.all([
      reviews.refetch(),
      client.invalidateQueries({ queryKey: ["project", projectId] }),
    ]);
  const latestReview = async () => (await fetchReviews(projectId)).items[0];
  const replacedBy = (reviewId: string) => async () =>
    (await latestReview())?.reviewId === reviewId;
  const movedFrom = (stale: Review) => async () => {
    const latest = await latestReview();
    return (
      latest !== undefined &&
      (latest.reviewId !== stale.reviewId || latest.status !== stale.status)
    );
  };
  const whenSameSession =
    (run: () => void) =>
    (
      _data: unknown,
      _input: unknown,
      started: IssuerSessionContext | undefined,
    ) => {
      if (isSameIssuerSession(started)) run();
    };

  return (
    <Loaded query={reviews}>
      {(data) => {
        const current = data.items[0];
        if (!current) {
          return (
            <Card>
              {project.status === "DRAFT" ? (
                <Empty title="심사를 신청하지 않았어요">
                  개요·서류 탭에서 증빙을 첨부한 뒤 심사를 신청해 주세요.
                </Empty>
              ) : (
                <Empty title="심사 결과를 기다리고 있어요">
                  <button className="pg-btn" onClick={refresh}>
                    다시 확인
                  </button>
                </Empty>
              )}
            </Card>
          );
        }
        if (isInTransit(project.status, current)) {
          return (
            <>
              <Card
                title="심사·가치평가 결과"
                badge={<Badge tone="blue">접수됨</Badge>}
              >
                <Callout>
                  증권사로 전달 중이에요. 전달되면 새 심사 상태가 표시돼요.{" "}
                  {settle.waiting ? (
                    "반영을 확인하고 있어요."
                  ) : (
                    <button
                      className="pg-btn"
                      type="button"
                      onClick={() => settle.start(movedFrom(current), refresh)}
                    >
                      다시 확인
                    </button>
                  )}
                </Callout>
              </Card>
              <ReviewHistory items={data.items} />
            </>
          );
        }
        const status = statusLabel(REVIEW_STATUS, current.status);
        const since = current.decidedAt ?? "";
        const fresh = docs.filter(
          (doc) => Date.parse(doc.uploadedAt) > (since ? Date.parse(since) : 0),
        );
        const valuation = valuations.data?.items[0];
        return (
          <>
            {project.status === "SUPPLEMENT_REQUIRED" &&
              current.status === "SUPPLEMENT_REQUIRED" && (
                <Card
                  title="보완 자료 제출"
                  badge={<Badge tone="warn">보완 요청</Badge>}
                >
                  <Callout tone="warn">
                    <b>보완 요청 사유</b>
                    <br />
                    {current.reason ?? "증권사가 보완 자료를 요청했어요."}
                  </Callout>
                  <DocTable docs={docs} freshAfter={since} />
                  <DocUpload projectId={projectId} onUploaded={add} />
                  <div className="pg-check">
                    <div style={{ flex: 1 }}>
                      <b>보완 자료 제출</b>
                      <div className="pg-muted" style={{ fontSize: "0.88rem" }}>
                        {fresh.length
                          ? `새로 첨부한 서류 ${fresh.length}건을 제출해요.`
                          : "보완 요청 이후 새로 첨부한 서류가 있어야 제출할 수 있어요."}
                      </div>
                    </div>
                    <button
                      className="pg-btn primary"
                      type="button"
                      disabled={!fresh.length || supplement.isPending}
                      onClick={() =>
                        supplement.mutate(
                          {
                            reviewId: current.reviewId,
                            documentIds: fresh.map((doc) => doc.documentId),
                          },
                          {
                            onSuccess: whenSameSession(() =>
                              settle.start(movedFrom(current), refresh),
                            ),
                          },
                        )
                      }
                    >
                      보완 자료 제출
                    </button>
                  </div>
                  {supplement.isError && <ErrorNote error={supplement.error} />}
                </Card>
              )}
            {project.status === "REJECTED" && current.status === "REJECTED" && (
              <Card title="심사 재신청" badge={<Badge tone="red">반려</Badge>}>
                <Callout tone="red">
                  <b>반려 사유</b>
                  <br />
                  {current.reason ?? "-"}
                </Callout>
                <p className="pg-muted" style={{ fontSize: "0.88rem" }}>
                  서류를 새로 첨부해 다시 신청하면 새 심사가 시작돼요. 이전 반려
                  이력은 남아요. 아래 목록은 이 화면에서 이번에 올린 파일만 보여
                  줘요.
                </p>
                <DocTable docs={docs} freshAfter={since} />
                <DocUpload projectId={projectId} onUploaded={add} />
                <div className="pg-check">
                  <div style={{ flex: 1 }}>
                    <b>심사 다시 신청</b>
                  </div>
                  <button
                    className="pg-btn primary"
                    type="button"
                    disabled={!fresh.length || reapply.isPending}
                    onClick={() =>
                      reapply.mutate(
                        docs.map((doc) => doc.documentId),
                        {
                          onSuccess: (data, input, started) =>
                            whenSameSession(() =>
                              settle.start(replacedBy(data.reviewId), refresh),
                            )(data, input, started),
                        },
                      )
                    }
                  >
                    심사 다시 신청
                  </button>
                </div>
                {reapply.isError && <ErrorNote error={reapply.error} />}
              </Card>
            )}
            <Card
              title="심사·가치평가 결과"
              badge={<Badge tone={status.tone}>{status.label}</Badge>}
            >
              {(current.status === "RECEIVED" ||
                current.status === "UNDER_REVIEW") && (
                <Callout>
                  증권사가 심사하고 있어요. 결과가 확정되면 이곳에 공개돼요.{" "}
                  <button className="pg-btn" onClick={refresh}>
                    다시 확인
                  </button>
                </Callout>
              )}
              <Kv
                rows={[
                  ["심사 번호", current.reviewId],
                  ["상태", status.label],
                  ["결정 일시", dateTime(current.decidedAt)],
                ]}
              />
              {valuation && (
                <>
                  <h3 style={{ margin: "18px 0 8px", fontSize: "0.95rem" }}>
                    모의 가치평가{" "}
                    <Badge
                      tone={valuation.status === "APPROVED" ? "ok" : "red"}
                    >
                      {valuation.status === "APPROVED" ? "승인" : "반려"}
                    </Badge>
                  </h3>
                  <Kv
                    rows={[
                      ["평가 금액", formatWon(valuation.estimatedValue)],
                      ["평가 요약", valuation.summary],
                    ]}
                  />
                </>
              )}
              <p className="pg-hint">
                공개 확정된 결과만 표시돼요. 내부 평가와 직원 메모는 제공되지
                않아요.
              </p>
            </Card>
            <ReviewHistory items={data.items.slice(1)} />
          </>
        );
      }}
    </Loaded>
  );
}

function ReviewHistory({ items }: { items: Review[] }) {
  if (!items.length) return null;
  return (
    <Card title="이전 심사 이력">
      <table className="pg-table">
        <thead>
          <tr>
            <th>결정일</th>
            <th>결과</th>
            <th>사유</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.reviewId}>
              <td>{dateTime(item.decidedAt)}</td>
              <td>{statusLabel(REVIEW_STATUS, item.status).label}</td>
              <td>{item.reason ?? "-"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}
