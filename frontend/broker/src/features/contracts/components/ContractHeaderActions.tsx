import { useEffect, useState, useTransition } from "react";
import { PlusIcon } from "@/shared/ui/icons";
import { createContractAction } from "../actions";

export interface RegisterableRequest {
  id: string;
  title: string;
  company: string;
  amountLabel: string;
}

/** 페이지 제목 오른쪽 버튼. 계약 단계로 이동한 발행 신청만 계약으로 등록할 수 있다. */
export function ContractHeaderActions({
  requests,
}: {
  requests: RegisterableRequest[];
}) {
  const [open, setOpen] = useState(false);
  const [selectedId, setSelectedId] = useState("");
  const [share, setShare] = useState("60");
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
    setSelectedId(requests[0]?.id ?? "");
    setShare("60");
    setError(null);
    setDone(null);
    setOpen(true);
  }

  function submit() {
    setError(null);
    startTransition(async () => {
      const result = await createContractAction(selectedId, Number(share));
      if (result.ok) {
        setOpen(false);
        setDone("계약을 등록했습니다. 목록 맨 위에서 확인할 수 있습니다.");
      } else {
        setError(result.message);
      }
    });
  }

  return (
    <>
      <button
        type="button"
        disabled={requests.length === 0}
        title={
          requests.length === 0
            ? "계약 단계로 이동한 발행 신청이 없습니다."
            : undefined
        }
        onClick={openDialog}
        className="flex h-11 items-center gap-2 rounded-lg bg-accent px-6 text-body font-bold text-white shadow-[0_4px_12px_rgb(36_130_197/0.25)] transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-40"
      >
        <PlusIcon className="h-4 w-4" />
        계약 등록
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
            aria-labelledby="contract-create-title"
            onClick={(event) => event.stopPropagation()}
            className="w-full max-w-[520px] rounded-2xl bg-white px-6 py-6 shadow-lift"
          >
            <h2 id="contract-create-title" className="text-title font-bold">
              투자계약 등록
            </h2>
            <p className="mt-1 text-small text-muted">
              발행 신청이 계약 단계로 이동한 사업의 계약서 초안을 만듭니다.
              사업당 계약은 1건입니다.
            </p>

            <fieldset className="mt-4 flex max-h-[240px] flex-col gap-2 overflow-y-auto">
              <legend className="mb-1 text-small font-bold">계약할 사업</legend>
              {requests.map((item) => (
                <label
                  key={item.id}
                  className={`flex cursor-pointer items-start gap-3 rounded-xl border px-4 py-3 transition ${
                    selectedId === item.id
                      ? "border-accent bg-[#e6f1f8]"
                      : "border-line hover:border-accent/50"
                  }`}
                >
                  <input
                    type="radio"
                    name="contract-request"
                    value={item.id}
                    checked={selectedId === item.id}
                    onChange={() => setSelectedId(item.id)}
                    className="mt-1 accent-accent"
                  />
                  <span className="min-w-0">
                    <span className="block text-body font-bold">
                      {item.title}
                    </span>
                    <span className="block text-small text-muted">
                      {item.company} · {item.amountLabel} · {item.id}
                    </span>
                  </span>
                </label>
              ))}
            </fieldset>

            <label className="mt-4 flex items-center gap-3 text-small font-bold">
              기업 수익배분 비율
              <input
                type="number"
                min={1}
                max={99}
                value={share}
                onChange={(event) => setShare(event.target.value)}
                className="h-10 w-20 rounded-lg border border-line px-3 text-body font-normal tabular-nums outline-none focus:border-accent"
              />
              <span className="font-normal text-muted">
                % (투자자 {Math.max(0, 100 - (Number(share) || 0))}%)
              </span>
            </label>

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
                disabled={pending || selectedId === ""}
                className="h-11 flex-1 rounded-xl bg-accent text-body font-bold text-white transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {pending ? "등록 중…" : "계약 등록"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
