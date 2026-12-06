import { useEffect, useRef, useState } from "react";
import "./sort-select.css";

export default function SortSelect<T extends string>({
  value,
  options,
  onChange,
  label = "정렬",
}: {
  value: T;
  options: readonly (T | { value: T; label: string })[];
  onChange: (value: T) => void;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const items = options.map((o) =>
    typeof o === "string" ? { value: o, label: o } : o,
  );
  const current = items.find((o) => o.value === value)?.label ?? value;
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (e.target instanceof Node && !ref.current?.contains(e.target))
        setOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  return (
    <div className="sort-select" ref={ref}>
      <button
        type="button"
        className="sort-select-btn"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${label}: ${current}`}
        onClick={() => setOpen((o) => !o)}
      >
        {current}
        <svg viewBox="0 0 12 8" width="12" height="8" aria-hidden="true">
          <path
            d="M1 1.5l5 5 5-5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>
      {open && (
        <ul className="sort-select-menu" role="listbox" aria-label={label}>
          {items.map((o) => (
            <li key={o.value} role="option" aria-selected={value === o.value}>
              <button
                type="button"
                onClick={() => {
                  onChange(o.value);
                  setOpen(false);
                }}
              >
                {o.label}
                {value === o.value && (
                  <svg
                    viewBox="0 0 14 11"
                    width="14"
                    height="11"
                    aria-hidden="true"
                  >
                    <path
                      d="M1.5 5.5l4 4 7-8"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
