import { Badge } from "@/shared/ui/Badge";
import { Card, MoreLink } from "@/shared/ui/Card";
import { TODO_TOTAL, todos } from "../data";
import { useDoneTodos } from "../todo-state";

export function TodoList() {
  const { done, toggle } = useDoneTodos();
  const remaining = TODO_TOTAL - done.size;

  return (
    <Card
      title={
        <span className="flex items-center gap-2.5">
          업무 To-Do
          <span className="rounded-full bg-brand-soft px-2.5 py-0.5 text-small font-bold tabular-nums text-brand">
            {remaining}건
          </span>
        </span>
      }
      action={<MoreLink href="/todos" />}
    >
      <ul className="divide-y divide-line">
        {todos.slice(0, 4).map((todo) => {
          const finished = done.has(todo.key);
          return (
            <li key={todo.key}>
              <label className="flex cursor-pointer items-center gap-3 py-2.5 text-body">
                <input
                  type="checkbox"
                  checked={finished}
                  onChange={() => toggle(todo.key)}
                  className="h-[18px] w-[18px] shrink-0 cursor-pointer accent-brand"
                />
                <Badge
                  tone={todo.urgent ? "red" : "blue"}
                  className="w-[46px] shrink-0 text-center"
                >
                  {todo.urgent ? "긴급" : "일반"}
                </Badge>
                <span
                  className={`min-w-0 flex-1 truncate font-medium transition-colors ${
                    finished ? "text-muted line-through" : ""
                  }`}
                >
                  {todo.title}
                </span>
                <time className="shrink-0 text-caption tabular-nums text-muted">
                  {todo.due}
                </time>
              </label>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
