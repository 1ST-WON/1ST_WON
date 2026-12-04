import { useRouter } from "@/shared/lib/navigation";
import { useEffect, useRef, useState } from "react";
import { BellIcon } from "@/shared/ui/icons";
import { useLocalSet } from "@/shared/lib/useLocalSet";
import { notifications } from "../data";

/** 헤더의 알림 버튼. 누르면 알림 목록이 열리고, 알림을 누르면 읽음 처리하고 해당 화면으로 이동한다. */
export function NotificationBell() {
  const router = useRouter();
  const { values: read, add } = useLocalSet("portal-notification-read");
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const unread = notifications.filter((item) => !read.has(item.id));

  useEffect(() => {
    if (!open) return;
    const handlePointer = (event: PointerEvent) => {
      if (!wrapperRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", handlePointer);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("pointerdown", handlePointer);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  function openNotification(id: string, href: string) {
    add([id]);
    setOpen(false);
    router.push(href);
  }

  return (
    <div ref={wrapperRef} className="relative">
      <button
        type="button"
        aria-label={
          unread.length > 0
            ? `알림 (읽지 않은 알림 ${unread.length}건)`
            : "알림 (새 알림 없음)"
        }
        aria-expanded={open}
        aria-haspopup="true"
        onClick={() => setOpen((current) => !current)}
        className="relative rounded-lg p-1.5 transition hover:bg-brand-soft"
      >
        <BellIcon className="h-6 w-6" />
        {unread.length > 0 && (
          <span
            aria-hidden="true"
            className="absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-up px-1 text-[11px] font-bold leading-none text-white ring-2 ring-white"
          >
            {unread.length}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-full z-40 mt-2 w-[380px] max-w-[92vw] overflow-hidden rounded-2xl border border-line bg-white text-foreground shadow-lift">
          <div className="flex items-center justify-between px-5 py-3.5">
            <h2 className="text-body font-bold">
              알림{" "}
              <span className="text-brand tabular-nums">{unread.length}</span>
            </h2>
            <button
              type="button"
              disabled={unread.length === 0}
              onClick={() => add(notifications.map((item) => item.id))}
              className="text-small font-bold text-muted transition-colors hover:text-brand disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:text-muted"
            >
              모두 읽음
            </button>
          </div>
          <ul className="max-h-[420px] divide-y divide-line overflow-y-auto border-t border-line">
            {notifications.map((item) => {
              const isRead = read.has(item.id);
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => openNotification(item.id, item.href)}
                    className={`flex w-full items-start gap-3 px-5 py-3.5 text-left transition-colors hover:bg-brand-soft/60 ${isRead ? "" : "bg-[#f4f9fd]"}`}
                  >
                    <span
                      aria-hidden="true"
                      className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${isRead ? "bg-transparent" : "bg-up"}`}
                    />
                    <span className="min-w-0 flex-1">
                      <span
                        className={`block text-body ${isRead ? "font-medium text-foreground/75" : "font-bold"}`}
                      >
                        {item.title}
                      </span>
                      <span className="mt-0.5 block text-small text-muted">
                        {item.detail}
                      </span>
                      <time className="mt-1 block text-caption text-muted">
                        {item.time}
                      </time>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
