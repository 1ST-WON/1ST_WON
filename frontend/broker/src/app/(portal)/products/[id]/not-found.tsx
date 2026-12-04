import Link from "@/shared/ui/Link";

export default function ProductNotFound() {
  return (
    <section className="flex flex-col items-center gap-3 rounded-2xl border border-line bg-white px-6 py-20 text-center shadow-card">
      <p className="text-title font-bold">설정할 수 있는 상품이 아닙니다.</p>
      <p className="text-body text-muted">
        심사 승인된 신청만 상품으로 설정할 수 있습니다.
      </p>
      <Link
        href="/products"
        className="mt-2 flex h-11 items-center rounded-xl bg-accent px-6 text-body font-bold text-white transition hover:brightness-95"
      >
        상품 목록으로
      </Link>
    </section>
  );
}
