import { useLocation, useNavigate } from "react-router-dom";
import { refreshPortal } from "@/shared/api/portal";

export interface PageMetadata {
  title: string;
}

export class MissingRecord extends Error {}

export function notFound(): never {
  throw new MissingRecord();
}

export function usePathname() {
  return useLocation().pathname;
}

export function useRouter() {
  const navigate = useNavigate();
  return {
    push: (href: string) => void navigate(href),
    replace: (href: string) => void navigate(href, { replace: true }),
    refresh: refreshPortal,
  };
}
