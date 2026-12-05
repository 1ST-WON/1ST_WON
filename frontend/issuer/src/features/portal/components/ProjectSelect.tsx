import { useEffect, useRef, useState } from "react";

export type ProjectOption = { value: string; name: string };
export type ProjectOptionGroup = {
  title: string;
  tone: "live" | "prep" | "done";
  options: ProjectOption[];
};

type ProjectSelectProps = {
  groups: ProjectOptionGroup[];
  current: string;
  onSelect: (value: string) => void;
};

const EMPTY_LABEL = "등록된 사업 없음";

export function ProjectSelect({
  groups,
  current,
  onSelect,
}: ProjectSelectProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const visible = groups.filter((g) => g.options.length > 0);
  const currentName =
    visible.flatMap((g) => g.options).find((o) => o.value === current)?.name ??
    EMPTY_LABEL;

  useEffect(() => {
    if (!open) return;
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent && event.key !== "Escape") return;
      if (
        event instanceof MouseEvent &&
        rootRef.current?.contains(event.target as Node)
      )
        return;
      setOpen(false);
    };
    document.addEventListener("click", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("click", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  return (
    <div className="ps" ref={rootRef}>
      <button
        type="button"
        className="ps-btn"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="사업 선택"
        onClick={() => setOpen((value) => !value)}
      >
        <span>{currentName}</span>
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path
            d="M3.5 6l4.5 4.5L12.5 6"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>
      <div className="ps-menu" role="listbox" hidden={!open}>
        {visible.map((group) => (
          <div key={group.tone} className={`ps-group ${group.tone}`}>
            <p>
              <i></i>
              {group.title}
              <em>{group.options.length}</em>
            </p>
            {group.options.map((option) => (
              <button
                key={option.value}
                type="button"
                className={`ps-opt ${option.value === current ? "on" : ""}`}
                role="option"
                aria-selected={option.value === current}
                onClick={() => {
                  setOpen(false);
                  onSelect(option.value);
                }}
              >
                <span>{option.name}</span>
                <svg viewBox="0 0 16 16" aria-hidden="true">
                  <path
                    d="M3.5 8.5l3 3 6-7"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
