import Link from "@/shared/ui/Link";
import { useState } from "react";
import { Badge } from "@/shared/ui/Badge";
import { ChevronRightIcon } from "@/shared/ui/icons";
import { TODO_TOTAL, todos } from "../data";
import { useDoneTodos } from "../todo-state";

type Filter = "ALL" | "OPEN" | "DONE" | "URGENT";

const FILTERS: Array<{ key: Filter; label: string }> = [
  { key: "ALL", label: "전체" },
  { key: "OPEN", label: "미완료" },
  { key: "URGENT", label: "긴급" },
  { key: "DONE", label: "완료" },
];

/** 업무 To-Do 전체 목록. 완료 표시는 이 브라우저에 저장된다. */
export function TodosView() {
  const { done, toggle } = useDoneTodos();
  const [filter, setFilter] = useState<Filter>("ALL");

  const matches = (key: string, urgent: boolean) => {
    if (filter === "OPEN") return !done.has(key);
    if (filter === "DONE") return done.has(key);
    if (filter === "URGENT") return urgent && !done.has(key);
    return true;
  };
  const items = todos.filter((todo) => matches(todo.key, todo.urgent));
  const counts: Record<Filter, number> = {
    ALL: todos.length,
    OPEN: todos.filter((todo) => !done.has(todo.key)).length,
    URGENT: todos.filter((todo) => todo.urgent && !done.has(todo.key)).length,
    DONE: todos.filter((todo) => done.has(todo.key)).length,
  };

  return (
    <section
      aria-label="업무 To-Do 목록"
      className="rounded-2xl border border-line bg-white px-6 py-5 shadow-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2.5 text-lead font-bold">
          업무 To-Do
          <span className="rounded-full bg-brand-soft px-2.5 py-0.5 text-small font-bold tabular-nums text-brand">
            {TODO_TOTAL - counts.DONE}건 남음
          </span>
        </h2>
        <div role="tablist" aria-label="업무 구분" className="flex gap-1">
          {FILTERS.map((item) => {
            const selected = item.key === filter;
            return (
              <button
                key={item.key}
                role="tab"
                type="button"
                aria-selected={selected}
                onClick={() => setFilter(item.key)}
                className={`h-9 rounded-lg px-3.5 text-small font-bold transition-colors ${
                  selected
                    ? "bg-brand text-white"
                    : "text-foreground/75 hover:bg-brand-soft hover:text-brand"
                }`}
              >
                {item.label}{" "}
                <span className="tabular-nums">{counts[item.key]}</span>
              </button>
            );
          })}
        </div>
      </div>

      {items.length === 0 ? (
        <p className="py-16 text-center text-body text-muted">
          해당하는 업무가 없습니다.
        </p>
      ) : (
        <ul className="mt-3 divide-y divide-line">
          {items.map((todo) => {
            const finished = done.has(todo.key);
            return (
              <li
                key={todo.key}
                className="flex items-center gap-3 py-3 text-body"
              >
                <input
                  type="checkbox"
                  checked={finished}
                  onChange={() => toggle(todo.key)}
                  aria-label={`${todo.title} 완료 표시`}
                  className="h-[18px] w-[18px] shrink-0 cursor-pointer accent-brand"
                />
                <Badge
                  tone={todo.urgent ? "red" : "blue"}
                  className="w-[46px] shrink-0 text-center"
                >
                  {todo.urgent ? "긴급" : "일반"}
                </Badge>
                <Link
                  href={todo.href}
                  className={`group flex min-w-0 flex-1 items-center gap-2 font-medium transition-colors hover:text-brand ${
                    finished ? "text-muted line-through" : ""
                  }`}
                >
                  <span className="truncate">{todo.title}</span>
                  <ChevronRightIcon className="h-4 w-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5" />
                </Link>
                <time className="w-[92px] shrink-0 text-right text-small tabular-nums text-muted">
                  {todo.due}
                </time>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
