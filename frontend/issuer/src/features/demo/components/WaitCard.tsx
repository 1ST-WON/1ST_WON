import { Link } from "react-router-dom";

type WaitCardProps = {
  title: string;
  sub: string;
  card: string;
  description: React.ReactNode;
  buttonLabel: string;
  to: string;
};

export function WaitCard({
  title,
  sub,
  card,
  description,
  buttonLabel,
  to,
}: WaitCardProps) {
  return (
    <>
      <div className="pf-title">
        <h1>{title}</h1>
      </div>
      <p className="pf-sub">{sub}</p>
      <section className="pf-card pf-wait">
        <i className="pf-wait-ico">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <rect
              x="4"
              y="5"
              width="16"
              height="15"
              rx="3"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
            />
            <path
              d="M4 10h16M9 3v4M15 3v4"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          </svg>
        </i>
        <h2>{card}</h2>
        <p>{description}</p>
        <Link className="pf-btn ghost pf-wait-btn" to={to}>
          {buttonLabel}
        </Link>
      </section>
    </>
  );
}
