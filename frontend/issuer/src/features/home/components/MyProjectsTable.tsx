import { useState } from "react";
import { Link } from "react-router-dom";
import { formatWonShort } from "@/shared/lib/money";

export type ProjectRowTone = "live" | "prep" | "done";
export type ProjectRow = {
  key: string;
  name: string;
  chip: string;
  tone: ProjectRowTone;
  amount: string | null;
  to: string;
};

type Filter = "all" | ProjectRowTone;
const TABS: { key: Filter; label: string }[] = [
  { key: "all", label: "전체" },
  { key: "live", label: "운영 중" },
  { key: "prep", label: "준비 중" },
  { key: "done", label: "종료" },
];

export function MyProjectsTable({ rows }: { rows: ProjectRow[] }) {
  const [filter, setFilter] = useState<Filter>("all");
  const countOf = (key: Filter) =>
    key === "all" ? rows.length : rows.filter((r) => r.tone === key).length;
  const list = filter === "all" ? rows : rows.filter((r) => r.tone === filter);

  return (
    <section className="db-card db-table">
      <h2 className="db-h">내 사업</h2>
      <div>
        <div className="db-tabs" role="tablist">
          {TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={tab.key === filter}
              className={tab.key === filter ? "on" : ""}
              onClick={() => setFilter(tab.key)}
            >
              {tab.label} {countOf(tab.key)}
            </button>
          ))}
        </div>
        <table className="db-tbl">
          <thead>
            <tr>
              <th>사업명</th>
              <th>상태</th>
              <th>확정 조달금액</th>
            </tr>
          </thead>
          <tbody>
            {list.length ? (
              list.map((row) => (
                <tr key={row.key}>
                  <td>
                    <Link to={row.to}>{row.name}</Link>
                  </td>
                  <td>
                    <Link to={row.to}>
                      <span className={`db-st ${row.tone}`}>
                        <i></i>
                        {row.chip}
                      </span>
                    </Link>
                  </td>
                  <td>
                    <Link to={row.to}>
                      {row.amount
                        ? formatWonShort(row.amount).replace("원", " 원")
                        : "-"}
                    </Link>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={3} className="db-none">
                  해당하는 사업이 없습니다.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
