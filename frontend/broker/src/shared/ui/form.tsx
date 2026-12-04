import type { ReactNode } from "react";
import { formatKstDateTime } from "@/shared/lib/datetime";

export const inputClass =
  "h-11 w-full rounded-xl border border-line bg-[#f4f7fb] px-4 text-body outline-none transition focus:border-accent focus:bg-white focus:shadow-[0_0_0_3px_rgb(36_130_197/0.12)] disabled:cursor-not-allowed disabled:opacity-60";

export const primaryButtonClass =
  "h-11 rounded-xl bg-accent px-6 text-body font-bold text-white shadow-[0_4px_12px_rgb(36_130_197/0.25)] transition hover:brightness-95 disabled:cursor-not-allowed disabled:bg-[#c9d6ea] disabled:shadow-none";

export function FormField({
  id,
  label,
  hint,
  error,
  children,
}: {
  id: string;
  label: string;
  hint?: ReactNode;
  error?: string | null;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-small font-bold">
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-caption font-medium text-up">
          {error}
        </p>
      ) : (
        hint && <p className="text-caption text-muted">{hint}</p>
      )}
    </div>
  );
}

export function FormMessage({
  message,
}: {
  message: { tone: "error" | "success"; text: string } | null;
}) {
  if (!message) return null;
  return (
    <p
      role={message.tone === "error" ? "alert" : "status"}
      className={`rounded-xl px-4 py-2.5 text-small font-medium ${
        message.tone === "error"
          ? "bg-[#fdecee] text-up"
          : "bg-emerald-50 text-emerald-700"
      }`}
    >
      {message.text}
    </p>
  );
}

export function SavedStamp({
  label,
  updatedBy,
  updatedAt,
}: {
  label: string;
  updatedBy: string;
  updatedAt: string;
}) {
  return (
    <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-caption font-bold text-emerald-700 tabular-nums">
      {label} · {updatedBy} · {formatKstDateTime(updatedAt)}
    </span>
  );
}

export function RuleList({
  items,
  assumption,
}: {
  items: string[];
  assumption?: string;
}) {
  return (
    <>
      <ul className="flex list-disc flex-col gap-2 pl-4 text-small text-foreground/80 marker:text-muted">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
      {assumption && (
        <p className="mt-3 rounded-xl bg-[#fff8e6] px-4 py-2.5 text-caption text-[#8a5a00]">
          {assumption}
        </p>
      )}
    </>
  );
}
