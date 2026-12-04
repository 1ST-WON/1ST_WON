import Link from "@/shared/ui/Link";
import { useEffect, useRef, useState } from "react";
import { SearchIcon } from "@/shared/ui/icons";
import { allMenuItems } from "../data";

const MAX_RESULTS = 8;

export function MenuSearch() {
  const [query, setQuery] = useState("");
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        inputRef.current?.focus();
      }
    };
    document.addEventListener("keydown", handleShortcut);
    return () => document.removeEventListener("keydown", handleShortcut);
  }, []);

  const keyword = query.trim().toLowerCase();
  const results =
    keyword === ""
      ? []
      : allMenuItems
          .filter((item) => item.title.toLowerCase().includes(keyword))
          .slice(0, MAX_RESULTS);
  const showResults = focused && keyword !== "";

  return (
    <div role="search" className="relative hidden lg:block">
      <div className="flex h-10 w-[300px] items-center gap-2 rounded-full bg-[#f4f6fa] px-4 ring-1 ring-line transition focus-within:bg-white focus-within:ring-accent/50">
        <SearchIcon className="h-[18px] w-[18px] shrink-0 text-foreground/70" />
        <input
          ref={inputRef}
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              setQuery("");
              inputRef.current?.blur();
            }
          }}
          placeholder="메뉴명·업무코드 검색"
          aria-label="메뉴 검색"
          className="w-full bg-transparent text-small text-foreground outline-none placeholder:text-muted [&::-webkit-search-cancel-button]:appearance-none"
        />
        <kbd className="ml-2 shrink-0 rounded-md border border-line bg-white px-1.5 py-0.5 text-[11px] font-medium text-muted">
          Ctrl+K
        </kbd>
      </div>

      {showResults && (
        <div className="absolute right-0 top-full z-40 mt-2 w-[320px] rounded-2xl border border-line bg-white py-2 text-foreground shadow-lift">
          {results.length === 0 ? (
            <p className="px-4 py-3 text-body text-muted">
              &lsquo;{query.trim()}&rsquo;에 맞는 메뉴가 없습니다.
            </p>
          ) : (
            <ul>
              {results.map((item) => (
                <li key={`${item.id}-${item.title}`}>
                  <Link
                    href={item.href ?? "#"}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => setQuery("")}
                    className="flex items-center px-4 py-2.5 text-body font-medium transition-colors hover:bg-brand-soft hover:text-accent"
                  >
                    {item.title}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
