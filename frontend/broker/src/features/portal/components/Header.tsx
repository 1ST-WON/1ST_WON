import Image from "@/shared/ui/Image";
import Link from "@/shared/ui/Link";
import { Suspense } from "react";
import { GlobalNav, GlobalNavView } from "./GlobalNav";
import { MenuSearch } from "./MenuSearch";
import { NotificationBell } from "./NotificationBell";
import { SidebarToggle } from "./SidebarToggle";
import { UserMenu } from "./UserMenu";

export function Header() {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-white text-foreground shadow-[0_1px_8px_rgb(16_24_40/0.04)]">
      <div className="relative flex h-[66px] items-center gap-8 px-4 lg:px-8">
        <div className="-mr-4 flex items-center">
          <Suspense fallback={null}>
            <SidebarToggle />
          </Suspense>
        </div>
        <Link href="/dashboard" className="flex shrink-0 items-center gap-2.5">
          <Image
            src={`${import.meta.env.BASE_URL}images/symbol.png`}
            alt=""
            width={32}
            height={32}
            priority
            className="h-8 w-8"
          />
          <span className="font-brand text-title font-bold text-brand">
            우리투자증권
          </span>
        </Link>

        {/* 메뉴는 로고와 오른쪽 도구 사이의 가운데에 둔다. 화면이 아주 넓으면(1800px 이상) 헤더 전체의 가운데에 맞춘다. */}
        <div className="flex h-full flex-1 justify-center min-[1800px]:pointer-events-none min-[1800px]:absolute min-[1800px]:inset-0 min-[1800px]:flex-none">
          <div className="h-full min-[1800px]:pointer-events-auto">
            <Suspense fallback={<GlobalNavView pathname={null} />}>
              <GlobalNav />
            </Suspense>
          </div>
        </div>

        <div className="ml-auto flex items-center gap-5">
          <MenuSearch />
          <NotificationBell />
          <UserMenu />
        </div>
      </div>
    </header>
  );
}
