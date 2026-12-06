import { Link } from "react-router-dom";
import { useCompany } from "@/features/company/hooks/useCompany";
import { useProjectBoard } from "@/features/portal/hooks/useProjects";
import { Badge, Card, Empty, Loaded } from "@/features/projects/components/ui";
import {
  PROJECT_STATUS,
  SECURITY_STATUS,
  statusLabel,
} from "@/features/projects/labels";

export default function ProjectsPage() {
  const company = useCompany();
  const { query: projects, overviewOf } = useProjectBoard();
  return (
    <>
      <div className="pg-title">
        <div>
          <h1>사업 관리</h1>
          <p>등록한 사업과 진행 상태를 확인해요.</p>
        </div>
        {company?.status === "APPROVED" && (
          <Link className="pg-btn primary" to="/projects/new">
            사업 등록
          </Link>
        )}
      </div>
      <Loaded query={projects}>
        {({ items }) => (
          <Card>
            {items.length ? (
              <table className="pg-table">
                <thead>
                  <tr>
                    <th>사업명</th>
                    <th>심사</th>
                    <th>증권 상태</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => (
                    <tr key={item.projectId}>
                      <td>
                        <Link to={`/projects/${item.projectId}/overview`}>
                          {item.name}
                        </Link>
                      </td>
                      <td>
                        <Badge tone={PROJECT_STATUS[item.status].tone}>
                          {PROJECT_STATUS[item.status].label}
                        </Badge>
                      </td>
                      <td>
                        <SecurityCell
                          securityId={item.securityId}
                          lifecycle={
                            overviewOf(item.securityId)?.lifecycleStatus
                          }
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <Empty title="등록한 사업이 없어요">
                사업을 등록하면 이곳에서 진행 상태를 확인할 수 있어요.
              </Empty>
            )}
          </Card>
        )}
      </Loaded>
    </>
  );
}

// 증권 상태를 아직 못 받았거나 조회가 실패하면 상태를 단정하지 않는다.
function SecurityCell({
  securityId,
  lifecycle,
}: {
  securityId: string | null;
  lifecycle: string | undefined;
}) {
  if (!securityId) return <>-</>;
  if (!lifecycle) return <Badge>확인 중</Badge>;
  const status = statusLabel(SECURITY_STATUS, lifecycle);
  return <Badge tone={status.tone}>{status.label}</Badge>;
}
