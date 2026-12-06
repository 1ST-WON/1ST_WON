import { Link, useParams } from "react-router-dom";
import { NOTICES } from "@/features/home/notices";
import { Card, Empty } from "@/features/projects/components/ui";

const BODY: Record<number, string> = {
  1: "사이드바에서 사업을 고르면 사업 현황, 실적, 증권 관리, 이익 분배 단계를 차례로 확인할 수 있어요.",
  2: "증권 관리 결과 화면에서 발행 좌수와 증권사 계좌부 일치 여부를 확인할 수 있어요.",
  3: "실적이 확정되면 분배 회차가 열리고, 분배금과 지급 결과를 이익 분배·지급 결과 화면에서 볼 수 있어요.",
  4: "분배 회차가 열리면 보고 기간과 요약을 입력하고 증빙을 첨부해 제출해요. 증권사가 검토한 결과도 같은 화면에서 확인해요.",
  5: "모집이 성립하지 않으면 청약 자금은 증권사 절차에 따라 환불돼요. 자세한 일정은 증권사가 안내해요.",
};

export default function NoticesPage() {
  const { id } = useParams();
  const selected = NOTICES.find((notice) => String(notice.id) === id);

  if (id) {
    return (
      <>
        <div className="pg-title">
          <div>
            <div className="pg-crumb">
              <Link to="/notices">공지사항</Link> › 상세
            </div>
            <h1>{selected?.title ?? "공지사항"}</h1>
          </div>
        </div>
        <Card>
          {selected ? (
            <p>{BODY[selected.id]}</p>
          ) : (
            <Empty title="공지를 찾을 수 없어요" />
          )}
        </Card>
      </>
    );
  }
  return (
    <>
      <div className="pg-title">
        <div>
          <h1>공지사항</h1>
          <p>서비스 이용에 필요한 안내예요.</p>
        </div>
      </div>
      <Card>
        <table className="pg-table">
          <tbody>
            {NOTICES.map((notice) => (
              <tr key={notice.id}>
                <td style={{ width: 70 }}>
                  <span className="pg-badge blue">{notice.tag}</span>
                </td>
                <td>
                  <Link to={`/notices/${notice.id}`}>{notice.title}</Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </>
  );
}
