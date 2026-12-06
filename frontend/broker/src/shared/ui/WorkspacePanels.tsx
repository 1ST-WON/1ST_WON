import { useEffect, useId, useRef, useState, type ReactNode } from "react";

export function WorkspaceTabs({
  tabs,
}: {
  tabs: { label: string; content: ReactNode }[];
}) {
  const [index, setIndex] = useState(0);
  const id = useId();
  const active = Math.min(index, tabs.length - 1);
  return (
    <div>
      <div
        role="tablist"
        aria-label="상세 정보"
        className="mt-4 flex gap-1 overflow-x-auto border-b border-line"
      >
        {tabs.map(({ label }, i) => (
          <button
            key={label}
            id={`${id}-${i}`}
            role="tab"
            type="button"
            aria-selected={i === active}
            aria-controls={`${id}-panel`}
            tabIndex={i === active ? 0 : -1}
            onClick={() => setIndex(i)}
            onKeyDown={(event) => {
              const keys: Record<string, number> = {
                ArrowLeft: (i + tabs.length - 1) % tabs.length,
                ArrowRight: (i + 1) % tabs.length,
                Home: 0,
                End: tabs.length - 1,
              };
              if (!Object.hasOwn(keys, event.key)) return;
              event.preventDefault();
              setIndex(keys[event.key]);
              document.getElementById(`${id}-${keys[event.key]}`)?.focus();
            }}
            className="-mb-px shrink-0 border-b-[3px] border-transparent px-5 py-3 text-body font-medium text-foreground/75 hover:text-accent aria-selected:border-accent aria-selected:font-bold aria-selected:text-accent"
          >
            {label}
          </button>
        ))}
      </div>
      <div
        id={`${id}-panel`}
        role="tabpanel"
        aria-labelledby={`${id}-${active}`}
        className="mt-5 space-y-4"
      >
        {tabs[active]?.content}
      </div>
    </div>
  );
}

export function WorkspaceStatusTabs({
  labels,
  value,
  onChange,
  includeAll = true,
}: {
  labels: Record<string, string>;
  value: string;
  onChange: (value: string) => void;
  includeAll?: boolean;
}) {
  const options = Object.entries(labels);
  if (includeAll) options.unshift(["", "전체"]);
  return (
    <div
      aria-label="상태 필터"
      role="group"
      className="flex flex-wrap gap-1 border-b border-line"
    >
      {options.map(([key, label]) => (
        <button
          key={key}
          type="button"
          aria-pressed={value === key}
          onClick={() => onChange(key)}
          className="-mb-px border-b-[3px] border-transparent px-5 py-3 text-lead text-muted aria-pressed:border-accent aria-pressed:font-bold aria-pressed:text-accent"
        >
          {label}
        </button>
      ))}
    </div>
  );
}

export function WorkspaceDialog({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const heading = useId();
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={heading}
      onCancel={onClose}
      className="m-auto w-[min(90vw,560px)] rounded-2xl bg-white p-6 shadow-lift backdrop:bg-black/40"
    >
      <div className="mb-4 flex items-center justify-between gap-3">
        <h3 id={heading} className="text-title font-bold">
          {title}
        </h3>
        <button
          type="button"
          className="text-brand underline"
          onClick={onClose}
        >
          닫기
        </button>
      </div>
      {children}
    </dialog>
  );
}

export function WorkspaceTable({
  className = "",
  columns,
  rows,
  selectedId,
  onSelect,
}: {
  className?: string;
  columns: string[];
  rows: { id: string; cells: ReactNode[] }[];
  selectedId?: string;
  onSelect?: (id: string) => void;
}) {
  if (!rows.length)
    return (
      <p className="py-12 text-center text-body text-muted">
        조건에 맞는 항목이 없습니다.
      </p>
    );
  return (
    <div className="max-h-[560px] overflow-auto">
      <table className={`w-full text-small ${className}`}>
        <thead className="sticky top-0 z-10 bg-[#f1f4f9] text-muted">
          <tr>
            {columns.map((column) => (
              <th
                key={column}
                scope="col"
                className="px-3 py-2.5 text-left font-medium"
              >
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ id, cells }) => (
            <tr
              key={id}
              className={`border-b border-line/70 ${selectedId === id ? "bg-[#dcebf6]" : "hover:bg-[#f7f9fd]"}`}
            >
              {cells.map((cell, i) => (
                <td key={columns[i]} className="break-words px-3 py-3">
                  {i === 0 && onSelect ? (
                    <button
                      type="button"
                      aria-pressed={selectedId === id}
                      onClick={() => onSelect(id)}
                      className="break-all text-left font-bold text-brand"
                    >
                      {cell}
                    </button>
                  ) : (
                    (cell ?? "—")
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
