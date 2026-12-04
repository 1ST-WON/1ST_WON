import { MenuIcon } from "@/shared/ui/icons";
import { HOME_SIDEBAR_ID } from "./SidebarGate";
import { useSidebar } from "./SidebarState";

/** 헤더 맨 왼쪽의 햄버거 버튼. 누르면 사이드바가 열리고 닫힌다. */
export function SidebarToggle() {
  const { open, toggleSidebar } = useSidebar();

  return (
    <button
      type="button"
      onClick={toggleSidebar}
      aria-label={open ? "사이드 메뉴 닫기" : "사이드 메뉴 열기"}
      aria-expanded={open}
      aria-controls={HOME_SIDEBAR_ID}
      className={`-ml-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg transition-colors ${
        open
          ? "bg-brand-soft text-accent"
          : "text-foreground/80 hover:bg-brand-soft hover:text-accent"
      }`}
    >
      <MenuIcon className="h-6 w-6" />
    </button>
  );
}
