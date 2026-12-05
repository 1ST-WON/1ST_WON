import { Link } from "react-router-dom";

type StepState = "done" | "now" | "wait";
type CompletionStep = {
  name: string;
  state: StepState;
  date?: string;
  note?: string;
};

type CompletionViewProps = {
  badge: string;
  title: React.ReactNode;
  sub: React.ReactNode;
  caption: string;
  image: string;
  stats: [label: string, value: string][];
  flowTitle: string;
  flowTag: string;
  steps: CompletionStep[];
  note: string;
  footer: { label: string; to: string; primary?: boolean }[];
};

const TAG: Record<StepState, React.ReactNode> = {
  done: <i className="hc-done">• 완료</i>,
  now: <i className="hc-now">• 진행 중</i>,
  wait: <i className="hc-wait">대기</i>,
};
const WIDE_FLOW_STEPS = 4;

export function CompletionView(props: CompletionViewProps) {
  return (
    <article className="hc-card">
      <section className="hc-hero">
        <div className="hc-hero-text">
          <span className="hc-badge">• {props.badge}</span>
          <h1>{props.title}</h1>
          <p>{props.sub}</p>
          <small>{props.caption}</small>
        </div>
        <img
          className="hc-hero-img"
          src={`${import.meta.env.BASE_URL}${props.image}`}
          alt=""
          aria-hidden="true"
        />
      </section>
      <section className="hc-stats">
        {props.stats.map(([label, value]) => (
          <div key={label}>
            <span>{label}</span>
            <b>{value}</b>
          </div>
        ))}
      </section>
      <section className="hc-flow">
        <div className="hc-flow-head">
          <h2>{props.flowTitle}</h2>
          <span className="hc-ok">• {props.flowTag}</span>
        </div>
        <div
          className={`hc-steps ${props.steps.length > WIDE_FLOW_STEPS ? "c3" : ""}`}
        >
          {props.steps.map((step) => (
            <div key={step.name} className={`hc-step ${step.state}`}>
              <b>{step.name}</b>
              {TAG[step.state]}
              <small>{step.date ?? "-"}</small>
              <small>{step.note ?? ""}</small>
            </div>
          ))}
        </div>
        <p className="hc-note">{props.note}</p>
      </section>
      <section className="hc-foot">
        {props.footer.map((item) => (
          <Link
            key={item.to}
            className={`gp-btn ${item.primary ? "hc-primary" : "white"}`}
            to={item.to}
          >
            {item.label}
          </Link>
        ))}
      </section>
    </article>
  );
}
