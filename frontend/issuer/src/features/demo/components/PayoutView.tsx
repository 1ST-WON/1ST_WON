import { Fragment } from "react";
import { Link } from "react-router-dom";
import { PageTop } from "./PageTop";
import { Steps, type StepItem } from "./Steps";

type PayoutViewProps = {
  name: string;
  title: string;
  chip: string;
  tone: string;
  bigLabel: string;
  big: string;
  rows: [label: string, value: string, tone?: string][];
  steps: StepItem[];
  button: { label: string; to: string };
};

export function PayoutView(props: PayoutViewProps) {
  return (
    <>
      <PageTop name={props.name} />
      <div className="pf-title">
        <h1>{props.title}</h1>
        <em className={`pf-chip ${props.tone}`}>• {props.chip}</em>
      </div>
      <p className="pf-sub">
        예정액과 실제 지급액은 각각의 확인 결과를 기준으로 표시합니다.
      </p>
      <div className="pf-grid pf2">
        <section className="pf-card">
          <span className="pf-k">{props.bigLabel}</span>
          <div className="pf-big">{props.big}</div>
          <dl className="pf-lines">
            {props.rows.map(([label, value, tone]) => (
              <Fragment key={label}>
                <dt>{label}</dt>
                <dd className={tone ?? ""}>{value}</dd>
              </Fragment>
            ))}
          </dl>
        </section>
        <section className="pf-card">
          <h2>남은 금융 업무</h2>
          <Steps steps={props.steps} />
          <Link className="pf-btn ghost" to={props.button.to}>
            {props.button.label}
          </Link>
        </section>
      </div>
    </>
  );
}
