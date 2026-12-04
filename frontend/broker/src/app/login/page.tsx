import type { PageMetadata } from "@/shared/lib/navigation";
import { LoginPanel } from "@/features/portal/components/LoginPanel";

export const metadata: PageMetadata = {
  title: "직원 로그인 | 우리투자증권 현업 포털",
};

// 직접 주소로 들어오거나 로그인이 만료된 경우에 쓰는 화면이다. 첫 화면에서는 로그인 창이 뜬다.
export default function LoginPage() {
  return (
    <main className="flex flex-1 items-center justify-center bg-[#e6f1f8] px-4 py-12">
      <div className="w-full max-w-[440px] rounded-3xl border border-line bg-surface p-9 shadow-lift">
        <LoginPanel />
      </div>
    </main>
  );
}
