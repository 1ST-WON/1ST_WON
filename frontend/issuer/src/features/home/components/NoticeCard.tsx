import { Link } from "react-router-dom";
import { NOTICES } from "../notices";

export function NoticeCard() {
  return (
    <section className="db-card">
      <span className="db-eyebrow">NOTICE</span>
      <div className="db-title">
        <h2 className="db-h">공지사항</h2>
        <Link className="db-all" to="/notices">
          전체 보기 →
        </Link>
      </div>
      <ul className="db-notice">
        {NOTICES.map((notice) => (
          <li key={notice.id}>
            <Link to={`/notices/${notice.id}`}>
              <em>{notice.tag}</em>
              <span>{notice.title}</span>
              <svg viewBox="0 0 16 16" aria-hidden="true">
                <path
                  d="M6 3l5 5-5 5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </Link>
          </li>
        ))}
      </ul>
      <p className="db-fine">새 소식을 이곳에서 확인하세요.</p>
    </section>
  );
}
