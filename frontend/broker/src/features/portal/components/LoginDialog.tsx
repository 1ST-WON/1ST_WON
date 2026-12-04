import { useEffect, useRef } from "react";
import { LoginPanel } from "./LoginPanel";

/** 첫 화면 위에 뜨는 로그인 창. 바깥을 누르거나 Esc로 닫는다. */
export function LoginDialog({ onClose }: { onClose: () => void }) {
  const cardRef = useRef<HTMLDivElement>(null);
  // 뒤 화면이 다시 그려져 onClose가 새로 만들어져도 창 안의 포커스가 흔들리지 않게 최신 값만 따로 들고 있는다.
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  // 창이 처음 열릴 때만 직원 ID 칸에 커서를 둔다.
  useEffect(() => {
    cardRef.current?.querySelector<HTMLInputElement>("input")?.focus();
  }, []);

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCloseRef.current();
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, []);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 px-4"
      onClick={onClose}
    >
      <div
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="login-dialog-title"
        onClick={(event) => event.stopPropagation()}
        className="hero-slide relative max-h-[94vh] w-full max-w-[460px] overflow-y-auto rounded-3xl border border-white/30 bg-white/15 p-10 text-white shadow-[0_24px_70px_rgb(0_0_0/0.5)] backdrop-blur-2xl"
      >
        <button
          type="button"
          aria-label="로그인 창 닫기"
          onClick={onClose}
          className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full text-white/75 transition hover:bg-white/15 hover:text-white"
        >
          <svg
            viewBox="0 0 24 24"
            className="h-5 w-5"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.8}
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
        <LoginPanel titleId="login-dialog-title" glass />
      </div>
    </div>
  );
}
