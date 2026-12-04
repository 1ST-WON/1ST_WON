import { useEffect, useState, useTransition } from "react";
import { PlusIcon } from "@/shared/ui/icons";
import { requestRegistrationAction } from "../actions";

export interface RequestableProduct {
  productNo: string;
  title: string;
  company: string;
  amountLabel: string;
}

/** 페이지 제목 오른쪽 버튼. 증권신고 효력이 발생한 상품의 전자등록을 요청한다. */
export function RegHeaderActions({
  products,
}: {
  products: RequestableProduct[];
}) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!open) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [open]);

  function openDialog() {
    setSelected(products[0]?.productNo ?? "");
    setError(null);
    setDone(null);
    setOpen(true);
  }

  function submit() {
    setError(null);
    startTransition(async () => {
      const result = await requestRegistrationAction(selected);
      if (result.ok) {
        setOpen(false);
        setDone("전자등록을 요청했습니다. 요청 상태로 목록에 추가됩니다.");
      } else {
        setError(result.message);
      }
    });
  }

  return (
    <>
      <button
        type="button"
        disabled={products.length === 0}
        title={
          products.length === 0
            ? "최종 발행 수량이 확정된 상품(배정 확정·환불 처리 완료)이 아직 없습니다."
            : undefined
        }
        onClick={openDialog}
        className="flex h-11 items-center gap-2 rounded-lg bg-accent px-6 text-body font-bold text-white shadow-[0_4px_12px_rgb(36_130_197/0.25)] transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-40"
      >
        <PlusIcon className="h-4 w-4" />
        등록 요청
      </button>

      {done && (
        <p
          role="status"
          className="fixed bottom-6 right-6 z-50 rounded-xl bg-navy px-5 py-3 text-small font-medium text-white shadow-lift"
        >
          {done}
          <button
            type="button"
            onClick={() => setDone(null)}
            className="ml-3 text-white/70 underline"
          >
            닫기
          </button>
        </p>
      )}

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4"
          onClick={() => setOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="reg-request-title"
            onClick={(event) => event.stopPropagation()}
            className="w-full max-w-[520px] rounded-2xl bg-white px-6 py-6 shadow-lift"
          >
            <h2 id="reg-request-title" className="text-title font-bold">
              전자등록 요청
            </h2>
            <p className="mt-1 text-small text-muted">
              최종 발행 수량이 확정된 상품만 요청할 수 있고, 실패한 상품은 다시
              요청할 수 있습니다.
            </p>
            <fieldset className="mt-4 flex max-h-[260px] flex-col gap-2 overflow-y-auto">
              <legend className="mb-1 text-small font-bold">요청할 상품</legend>
              {products.map((item) => (
                <label
                  key={item.productNo}
                  className={`flex cursor-pointer items-start gap-3 rounded-xl border px-4 py-3 transition ${
                    selected === item.productNo
                      ? "border-accent bg-[#e6f1f8]"
                      : "border-line hover:border-accent/50"
                  }`}
                >
                  <input
                    type="radio"
                    name="reg-product"
                    value={item.productNo}
                    checked={selected === item.productNo}
                    onChange={() => setSelected(item.productNo)}
                    className="mt-1 accent-accent"
                  />
                  <span className="min-w-0">
                    <span className="block text-body font-bold">
                      {item.title}
                    </span>
                    <span className="block text-small text-muted">
                      {item.company} · {item.amountLabel} · {item.productNo}
                    </span>
                  </span>
                </label>
              ))}
            </fieldset>
            {error && (
              <p
                role="alert"
                className="mt-3 rounded-xl bg-[#fdecee] px-4 py-2.5 text-small font-medium text-up"
              >
                {error}
              </p>
            )}
            <div className="mt-5 flex gap-2">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="h-11 flex-1 rounded-xl border border-line text-body font-bold text-foreground/80 hover:border-accent hover:text-accent"
              >
                취소
              </button>
              <button
                type="button"
                onClick={submit}
                disabled={pending || selected === ""}
                className="h-11 flex-1 rounded-xl bg-accent text-body font-bold text-white transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {pending ? "요청 중…" : "등록 요청"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
