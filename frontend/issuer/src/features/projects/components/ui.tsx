import type { ReactNode } from "react";
import type { UseQueryResult } from "@tanstack/react-query";
import { messageOf } from "../api";
import type { Tone } from "../labels";

export function Badge({
  tone = "gray",
  children,
}: {
  tone?: Tone;
  children: ReactNode;
}) {
  return (
    <span className={`pg-badge ${tone === "gray" ? "" : tone}`}>
      {children}
    </span>
  );
}

export function Card({
  title,
  badge,
  children,
}: {
  title?: string;
  badge?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="pg-card">
      {title && (
        <div className="pg-card-head">
          <h2>{title}</h2>
          {badge}
        </div>
      )}
      {children}
    </section>
  );
}

export function Kv({ rows }: { rows: [label: string, value: ReactNode][] }) {
  return (
    <dl className="pg-kv">
      {rows.map(([label, value]) => (
        <KvRow key={label} label={label} value={value} />
      ))}
    </dl>
  );
}

function KvRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <>
      <dt>{label}</dt>
      <dd className="num">{value}</dd>
    </>
  );
}

export function Empty({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="pg-empty">
      <b>{title}</b>
      {children}
    </div>
  );
}

export function Callout({
  tone,
  children,
}: {
  tone?: "warn" | "red" | "ok";
  children: ReactNode;
}) {
  return <div className={`pg-callout ${tone ?? ""}`}>{children}</div>;
}

export function Stepper({
  names,
  done,
}: {
  names: readonly string[];
  done: boolean[];
}) {
  const now = done.indexOf(false);
  return (
    <ol
      className="pg-stepper"
      style={{ gridTemplateColumns: `repeat(${names.length}, 1fr)` }}
    >
      {names.map((name, index) => (
        <li
          key={name}
          className={`pg-step ${done[index] ? "done" : index === now ? "now" : ""}`}
          aria-current={index === now ? "step" : undefined}
        >
          <i>{done[index] ? "✓" : index + 1}</i>
          {name}
          {done[index] && <span className="sr-only"> 완료</span>}
        </li>
      ))}
    </ol>
  );
}

export function ErrorNote({ error }: { error: unknown }) {
  return (
    <p role="alert" className="pg-err">
      {messageOf(error)}
    </p>
  );
}

// 조회 중·실패를 한 곳에서 처리한다. 성공하면 데이터(없으면 null)를 children으로 넘긴다.
// keepData면 다시 받기가 실패해도 이전에 받은 데이터가 있는 동안은 그 데이터로 그린다.
export function Loaded<T>({
  query,
  keepData = false,
  children,
}: {
  query: Pick<
    UseQueryResult<T>,
    "data" | "isPending" | "isError" | "error" | "fetchStatus"
  >;
  keepData?: boolean;
  children: (data: T) => ReactNode;
}) {
  if (query.isPending && query.fetchStatus !== "idle")
    return <div className="pg-skeleton" />;
  if (query.isError && !(keepData && query.data !== undefined)) {
    return (
      <Card>
        <Empty title="불러오지 못했어요">{messageOf(query.error)}</Empty>
      </Card>
    );
  }
  return <>{children(query.data as T)}</>;
}
