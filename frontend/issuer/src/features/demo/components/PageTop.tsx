import { Fragment } from "react";
import { Link } from "react-router-dom";

export function PageTop({ name, trail }: { name: string; trail?: string[] }) {
  return (
    <div className="lh-top">
      <div className="gp-crumb">
        <Link to="/">성장</Link>
        <i>›</i>
        <span>{name}</span>
        {trail?.map((label) => (
          <Fragment key={label}>
            <i>›</i>
            <span>{label}</span>
          </Fragment>
        ))}
      </div>
    </div>
  );
}
