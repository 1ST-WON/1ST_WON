import { usePathname } from "@/shared/lib/navigation";
import { useEffect, useRef, useState } from "react";
import { ChevronDownIcon, LogOutIcon, UserCircleIcon } from "@/shared/ui/icons";
import { currentUser } from "../data";
import { signOutBroker } from "@/shared/api/browser-auth";

export function UserMenu() {
  const pathname = usePathname();
  // 메뉴를 연 경로를 기억한다. 페이지가 바뀌면(로그인 직후 포함) 저장된 경로와 달라져 자동으로 닫힌 상태가 된다.
  const [openedAt, setOpenedAt] = useState<string | null>(null);
  const open = openedAt === pathname;
  const [logoutError, setLogoutError] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  async function handleLogout() {
    try {
      await signOutBroker();
      window.location.replace(import.meta.env.BASE_URL);
    } catch {
      setLogoutError(true);
    }
  }

  useEffect(() => {
    if (!open) return;
    const handlePointer = (event: PointerEvent) => {
      if (!wrapperRef.current?.contains(event.target as Node))
        setOpenedAt(null);
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenedAt(null);
    };
    document.addEventListener("pointerdown", handlePointer);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("pointerdown", handlePointer);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  return (
    <div ref={wrapperRef} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="true"
        onClick={() => setOpenedAt(open ? null : pathname)}
        className="flex items-center gap-1.5 rounded-lg px-1.5 py-1 text-body font-medium transition hover:bg-brand-soft"
      >
        <UserCircleIcon className="h-6 w-6" />
        {currentUser.name}님
        <ChevronDownIcon
          className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open && (
        <div className="absolute right-0 top-full z-40 mt-2 w-56 rounded-2xl border border-line bg-white p-2 text-foreground shadow-lift">
          <div className="px-3 py-2.5">
            <p className="text-body font-bold">{currentUser.name}</p>
            <p className="mt-0.5 text-small text-muted">{currentUser.role}</p>
          </div>
          <div className="my-1 h-px bg-line" />
          {logoutError && <p role="alert">로그아웃을 다시 시도해 주세요.</p>}
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-body font-medium transition-colors hover:bg-brand-soft hover:text-accent"
          >
            <LogOutIcon className="h-[18px] w-[18px]" />
            로그아웃
          </button>
        </div>
      )}
    </div>
  );
}
