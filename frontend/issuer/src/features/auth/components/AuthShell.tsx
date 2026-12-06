import type { ReactNode } from "react";
import { Link } from "react-router-dom";

type AuthShellProps = {
  heading: ReactNode;
  lead: ReactNode;
  title: string;
  description: string;
  children: ReactNode;
  footer: ReactNode;
  headerAction?: ReactNode;
};

const assetUrl = (path: string) => `${import.meta.env?.BASE_URL ?? "/"}${path}`;

export function AuthShell({
  heading,
  lead,
  title,
  description,
  children,
  footer,
  headerAction,
}: AuthShellProps) {
  return (
    <div className="flex min-h-screen flex-col bg-paper text-ink">
      <header className="sticky top-0 z-30 flex h-[68px] items-center justify-between border-b border-paper-line bg-paper px-5 min-[961px]:h-[86px] min-[961px]:px-12">
        <Link to="/welcome" aria-label="우리투자증권">
          <img
            src={assetUrl("img/logo-woori.png")}
            alt="우리투자증권"
            className="h-10 w-auto"
          />
        </Link>
        <nav aria-label="메인 메뉴">
          {headerAction ?? (
            <Link
              to="/login"
              className="rounded-full bg-brand px-[30px] py-3 text-[0.98rem] font-bold tracking-tight text-white hover:bg-brand-dark"
            >
              로그인
            </Link>
          )}
        </nav>
      </header>

      <main
        id="main"
        className="mx-auto grid w-full max-w-[1360px] flex-1 grid-cols-1 items-center gap-6 overflow-hidden px-5 py-6 min-[861px]:grid-cols-[minmax(0,1fr)_495px] min-[861px]:gap-16 min-[861px]:px-8 min-[861px]:py-0"
      >
        <section className="relative z-10 flex flex-col justify-center min-[861px]:min-h-[420px]">
          <p className="mb-[22px] text-[0.98rem] font-medium text-[#4d5b6b]">
            우리투자증권의 기업금융, 1ST WON
          </p>
          <h1 className="mb-7 text-[36px] leading-[1.28] font-bold tracking-[-0.035em] min-[861px]:text-[56px]">
            {heading}
          </h1>
          <p className="text-[1.12rem] leading-[1.75] text-muted">{lead}</p>
          <img
            src={assetUrl("assets/logo.png")}
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-1/2 -z-10 h-auto w-[80%] -translate-x-1/2 -translate-y-1/2 opacity-[0.11] select-none min-[861px]:w-[min(640px,100%)]"
          />
        </section>

        <section className="relative z-10 order-first w-full justify-self-stretch rounded-[26px] border border-[#e6e8e4] bg-white px-6 py-8 min-[861px]:order-none min-[861px]:max-w-[495px] min-[861px]:p-[45px]">
          <p className="mb-1 text-[0.82rem] font-bold text-brand">
            기업 담당자
          </p>
          <h2 className="mb-3 text-[2.1rem] leading-[1.35] font-bold tracking-[-0.03em]">
            {title}
          </h2>
          <p className="mb-7 text-[0.92rem] text-muted">{description}</p>
          {children}
          <p className="mt-4 text-center text-[0.9rem] text-muted">{footer}</p>
        </section>
      </main>

      <footer className="border-t border-paper-line px-5 py-4 text-[0.78rem] text-muted min-[961px]:px-[38px]">
        우리투자증권 · 1ST WON
      </footer>
    </div>
  );
}
