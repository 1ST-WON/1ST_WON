import { useLayoutEffect, useRef } from "react";
import type { ReactNode } from "react";
import { Icon } from "@/shared/components/Icon";
import "./login-sheets.css";

const Card = ({
  art,
  title,
  tone,
  children,
  onClick,
}: {
  art: ReactNode;
  title: string;
  tone: string;
  children: ReactNode;
  onClick: () => void;
}) => (
  <button className={"welcome-card " + tone} onClick={onClick}>
    <span className="welcome-art" aria-hidden="true">
      {art}
    </span>
    <span className="welcome-text">
      <strong>{title}</strong>
      <small>{children}</small>
    </span>
    <Icon name="chevron" size={18} />
  </button>
);

export default function LoginWelcome({
  onSignup,
  onLogin,
  onClose,
  notify,
}: {
  onSignup: () => void;
  onLogin: () => void;
  onClose: () => void;
  notify: (message: string) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  // LoginMethods와 같은 방식으로 앱 화면 위에 바텀시트로 띄운다(배경은 메인 화면).
  useLayoutEffect(() => {
    const dialog = ref.current;
    const shell = dialog?.closest(".app-shell");
    if (!dialog || !shell) return;
    const align = () => {
      const box = shell.getBoundingClientRect();
      Object.assign(dialog.style, {
        left: box.left + "px",
        top: box.top + "px",
        width: box.width + "px",
        height: box.height + "px",
        borderRadius: getComputedStyle(shell).borderRadius,
      });
    };
    align();
    dialog.showModal();
    const observer = new ResizeObserver(align);
    observer.observe(shell);
    window.addEventListener("resize", align);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", align);
      dialog.close();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className="method-overlay"
      aria-labelledby="welcome-heading"
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <section className="method-sheet welcome-sheet">
        <button
          autoFocus
          className="method-close"
          aria-label="로그인 닫기"
          onClick={onClose}
        >
          <Icon name="close" />
        </button>
        <h2 id="welcome-heading">
          우리투자증권이
          <br />
          <mark>처음</mark>이신가요?
        </h2>
        <p className="welcome-sub">투자의 시작, 우리와 함께하세요</p>
        <Card
          tone="primary"
          onClick={onSignup}
          title="신규 계좌개설하기"
          art={
            <svg
              viewBox="0 0 24 24"
              width="26"
              height="26"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="10" cy="8" r="3.6" />
              <path d="M3.5 20c.6-3.6 3.4-5.6 6.5-5.6s5.9 2 6.5 5.6M19 6v6M16 9h6" />
            </svg>
          }
        >
          가입하고 증권계좌를 열면
          <br />
          청약과 거래를 시작할 수 있어요.
        </Card>
        <Card
          tone="plain"
          onClick={onLogin}
          title="바로 로그인하기"
          art={<Icon name="wallet" size={24} />}
        >
          이미 계정이 있다면 로그인하고
          <br />
          이어서 이용하세요.
        </Card>
        <nav className="welcome-links" aria-label="기타 메뉴">
          {["업무신청", "ID관리", "인증/OTP"].map((label) => (
            <button
              key={label}
              onClick={() => notify(label + "은(는) 준비 중이에요.")}
            >
              {label}
            </button>
          ))}
        </nav>
        <p className="welcome-note">
          투자 상품은 원금 손실이 발생할 수 있어요.
        </p>
      </section>
    </dialog>
  );
}
