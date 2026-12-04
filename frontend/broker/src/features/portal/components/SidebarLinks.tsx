import Link from "@/shared/ui/Link";
import { usePathname } from "@/shared/lib/navigation";
import {
  ClipboardCheckIcon,
  FileTextIcon,
  HomeIcon,
  InfoCircleIcon,
  MegaphoneIcon,
} from "@/shared/ui/icons";
import { favoriteItems, sidebarItems, type SidebarIcon } from "../data";

const icons: Record<SidebarIcon, typeof HomeIcon> = {
  home: HomeIcon,
  todo: ClipboardCheckIcon,
  approval: ClipboardCheckIcon,
  request: FileTextIcon,
  notice: MegaphoneIcon,
  info: InfoCircleIcon,
};

function isActive(pathname: string | null, href: string) {
  if (!pathname || href === "#") return false;
  const path = href.split("?")[0];
  return path === "/" ? pathname === "/" : pathname.startsWith(path);
}

export function MainLinks() {
  return <MainLinksView pathname={usePathname()} />;
}

export function MainLinksView({ pathname }: { pathname: string | null }) {
  return (
    <ul className="flex flex-col gap-1">
      {sidebarItems.map(({ label, icon, href, badge }) => {
        const Icon = icons[icon];
        const active = isActive(pathname, href);
        return (
          <li key={label}>
            <Link
              href={href}
              aria-current={active ? "page" : undefined}
              className={`flex h-11 items-center gap-3 rounded-xl px-3 text-body transition-colors ${
                active
                  ? "bg-accent font-bold text-white shadow-[0_4px_12px_rgb(36_130_197/0.3)]"
                  : "font-medium text-foreground/85 hover:bg-brand-soft hover:text-accent"
              }`}
            >
              <Icon className="h-5 w-5 shrink-0" />
              <span className="flex-1 whitespace-nowrap">{label}</span>
              {badge !== undefined && (
                <span
                  className={`min-w-7 shrink-0 rounded-full px-2 py-0.5 text-center text-caption font-bold ${
                    active
                      ? "bg-white/20 text-white"
                      : "bg-brand-soft text-accent"
                  }`}
                >
                  {badge}
                </span>
              )}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function FavoriteLinks() {
  return <FavoriteLinksView pathname={usePathname()} />;
}

export function FavoriteLinksView({ pathname }: { pathname: string | null }) {
  return (
    <ul className="mt-2 flex flex-col gap-0.5">
      {favoriteItems.map((item) => {
        const href = item.href ?? "#";
        const active = isActive(pathname, href);
        return (
          <li key={item.id}>
            <Link
              href={href}
              aria-current={active ? "page" : undefined}
              className={`flex h-10 items-center gap-3 rounded-xl px-3 text-body transition-colors ${
                active
                  ? "bg-brand-soft font-bold text-accent"
                  : "text-foreground/85 hover:bg-brand-soft hover:text-accent"
              }`}
            >
              <ClipboardCheckIcon className="h-5 w-5 shrink-0" />
              <span className="whitespace-nowrap">{item.title}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
