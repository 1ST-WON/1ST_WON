import { useEffect, type ReactNode } from "react";
import { useSidebar } from "./SidebarState";

export const HOME_SIDEBAR_ID = "portal-sidebar";

/** 사이드바는 처음에 닫혀 있고, 헤더의 햄버거 버튼을 누르면 서랍 형태로 열린다. */
export function SidebarGate({ drawer }: { drawer: ReactNode }) {
  const { open, closeSidebar } = useSidebar();

  useEffect(() => {
    if (!open) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeSidebar();
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [open, closeSidebar]);

  if (!open) return null;

  return (
    <div className="fixed inset-x-0 bottom-0 top-[66px] z-20">
      <button
        type="button"
        aria-label="사이드 메뉴 닫기"
        tabIndex={-1}
        onClick={closeSidebar}
        className="absolute inset-0 cursor-default bg-black/25"
      />
      <div
        id={HOME_SIDEBAR_ID}
        className="sidebar-drawer absolute inset-y-0 left-0 shadow-lift"
        // 서랍 안에서 메뉴 링크를 누르면 이동과 함께 닫는다.
        onClick={(event) => {
          if ((event.target as HTMLElement).closest("a")) closeSidebar();
        }}
      >
        {drawer}
      </div>
    </div>
  );
}
