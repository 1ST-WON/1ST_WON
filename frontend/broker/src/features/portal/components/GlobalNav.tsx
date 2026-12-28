import Link from "@/shared/ui/Link";
import { usePathname } from "@/shared/lib/navigation";
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ChevronDownIcon } from "@/shared/ui/icons";
import { navMenus } from "../data";
import {
  reviewerPayoutGuide,
  reviewerPayoutPath,
} from "../guide/reviewerTourState";

const activeUnderline =
  "after:absolute after:inset-x-3 after:bottom-0 after:h-[3px] after:rounded-full after:bg-accent";

export function GlobalNav() {
  const pathname = usePathname();
  const [params] = useSearchParams();
  return (
    <GlobalNavView
      pathname={pathname}
      payoutGuideHref={
        params.get("guide") === reviewerPayoutGuide
          ? reviewerPayoutPath(params)
          : undefined
      }
    />
  );
}

export function GlobalNavView({
  pathname,
  payoutGuideHref,
}: {
  pathname: string | null;
  payoutGuideHref?: string;
}) {
  const [openLabel, setOpenLabel] = useState<string | null>(null);
  const navRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (openLabel === null) return;
    const handlePointer = (event: PointerEvent) => {
      if (!navRef.current?.contains(event.target as Node)) setOpenLabel(null);
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenLabel(null);
    };
    document.addEventListener("pointerdown", handlePointer);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("pointerdown", handlePointer);
      document.removeEventListener("keydown", handleKey);
    };
  }, [openLabel]);

  return (
    <nav ref={navRef} aria-label="주 메뉴" className="hidden h-full xl:block">
      <ul className="flex h-full items-stretch gap-1">
        {navMenus.map((menu) => {
          const open = openLabel === menu.label;
          const active = menu.basePaths.some((base) =>
            pathname?.startsWith(base),
          );
          return (
            <li
              key={menu.label}
              className="relative flex"
              onMouseEnter={() => setOpenLabel(menu.label)}
              onMouseLeave={() => setOpenLabel(null)}
            >
              <button
                type="button"
                aria-expanded={open}
                aria-haspopup="true"
                data-reviewer-menu={menu.label}
                onClick={() => setOpenLabel(open ? null : menu.label)}
                className={`relative flex items-center gap-1 whitespace-nowrap px-3 text-body font-bold transition-colors ${
                  open || active
                    ? "text-accent"
                    : "text-foreground/85 hover:text-accent"
                } ${active ? activeUnderline : ""}`}
              >
                {menu.label}
                <ChevronDownIcon
                  className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`}
                />
              </button>
              {open && (
                <div className="absolute left-0 top-full z-40 w-52 pt-1">
                  <ul className="rounded-2xl border border-line bg-white py-2 text-foreground shadow-lift">
                    {menu.items.map((item) => (
                      <li key={item.id}>
                        <Link
                          href={
                            (item.href === "/distribution-payouts" &&
                              payoutGuideHref) ||
                            item.href ||
                            "#"
                          }
                          data-reviewer-menu-link={item.href}
                          onClick={() => setOpenLabel(null)}
                          className="flex items-center justify-between px-4 py-2.5 text-body font-medium transition-colors hover:bg-brand-soft hover:text-accent"
                        >
                          {item.title}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
