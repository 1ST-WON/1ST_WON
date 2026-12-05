import { Card, Kv } from "@/features/projects/components/ui";

export default function SupportPage() {
  return (
    <>
      <div className="pg-title">
        <div>
          <h1>지원 안내</h1>
          <p>사업 진행 중 궁금한 점은 담당 증권사에 문의해 주세요.</p>
        </div>
      </div>
      <Card title="문의 안내">
        <Kv
          rows={[
            ["담당", "우리투자증권 기업금융 담당"],
            [
              "안내",
              "심사·발행·분배 관련 문의는 사업 화면의 진행 상태를 먼저 확인해 주세요.",
            ],
            ["유의", "원금은 보장되지 않으며, 확정 조건은 증권사가 정해요."],
          ]}
        />
      </Card>
    </>
  );
}
