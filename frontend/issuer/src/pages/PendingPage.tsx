import { Link } from "react-router-dom";

export default function PendingPage() {
  return (
    <section className="db-card">
      <h2 className="db-h">아직 옮기는 중인 화면이에요</h2>
      <p className="db-desc">이 화면은 이후 단계에서 제공됩니다.</p>
      <Link className="db-all" to="/">
        홈으로 돌아가기 →
      </Link>
    </section>
  );
}
