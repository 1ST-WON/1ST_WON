import { Suspense } from "react";
import { PlusIcon, StarIcon } from "@/shared/ui/icons";
import {
  FavoriteLinks,
  FavoriteLinksView,
  MainLinks,
  MainLinksView,
} from "./SidebarLinks";

export function Sidebar() {
  return (
    <aside
      aria-label="사이드 메뉴"
      className="h-full w-[240px] overflow-y-auto border-r border-line bg-white px-3 py-7"
    >
      <Suspense fallback={<MainLinksView pathname={null} />}>
        <MainLinks />
      </Suspense>

      <div className="mx-2 my-6 h-px bg-line" />

      <div className="flex items-center justify-between px-3">
        <span className="flex items-center gap-2 text-body font-medium text-foreground/85">
          <StarIcon className="h-5 w-5" />
          즐겨찾기
        </span>
        <button
          type="button"
          aria-label="즐겨찾기 추가"
          className="rounded-md p-1 text-muted transition hover:bg-brand-soft hover:text-accent"
        >
          <PlusIcon className="h-[18px] w-[18px]" />
        </button>
      </div>
      <Suspense fallback={<FavoriteLinksView pathname={null} />}>
        <FavoriteLinks />
      </Suspense>
    </aside>
  );
}
