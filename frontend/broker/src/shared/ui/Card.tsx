import Link from "@/shared/ui/Link";
import type { ReactNode } from "react";
import { ChevronRightIcon } from "./icons";

interface CardProps {
  title?: ReactNode;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}

export function Card({ title, action, className = "", children }: CardProps) {
  return (
    <section
      className={`rounded-2xl border border-line bg-white px-6 py-5 shadow-card ${className}`}
    >
      {(title || action) && (
        <div className="mb-4 flex items-center justify-between gap-3">
          {title && <h2 className="text-lead font-bold">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function MoreLink({ href }: { href: string }) {
  return (
    <Link
      href={href}
      className="flex items-center text-small font-medium text-muted transition-colors hover:text-accent"
    >
      더보기
      <ChevronRightIcon className="h-3.5 w-3.5" />
    </Link>
  );
}
