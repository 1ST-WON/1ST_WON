import Link from "@/shared/ui/Link";

export default function SubscriptionNotFound() {
  return (
    <section className="flex flex-col items-center gap-3 rounded-2xl border border-line bg-white px-6 py-20 text-center shadow-card">
      <p className="text-title font-bold">청약 중인 상품이 아닙니다.</p>
      <p className="text-body text-muted">
        공개 예약된 상품만 청약·배정을 진행할 수 있습니다.
      </p>
      <Link
        href="/subscriptions"
        className="mt-2 flex h-11 items-center rounded-xl bg-accent px-6 text-body font-bold text-white transition hover:brightness-95"
      >
        청약·배정 현황으로
      </Link>
    </section>
  );
}
