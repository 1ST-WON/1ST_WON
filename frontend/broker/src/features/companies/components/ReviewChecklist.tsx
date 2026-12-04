import { useState, useTransition } from "react";
import { CheckIcon, ClipboardCheckIcon } from "@/shared/ui/icons";
import { setCheckAction } from "../actions";

interface Row {
  id: string;
  label: string;
  kind: "submit" | "verify";
  done: boolean;
}

export function ReviewChecklist({
  companyId,
  rows,
  editable,
}: {
  companyId: string;
  rows: Row[];
  editable: boolean;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function toggle(row: Row) {
    setError(null);
    startTransition(async () => {
      const result = await setCheckAction(companyId, row.id, !row.done);
      if (!result.ok) setError(result.message);
    });
  }

  const doneCount = rows.filter((row) => row.done).length;

  return (
    <section
      aria-label="증빙 검토 체크리스트"
      className="rounded-xl border border-line bg-white px-4 py-4"
    >
      <div className="flex items-center justify-between">
        <h3 className="flex items-center gap-2 text-body font-bold">
          <ClipboardCheckIcon className="h-5 w-5 text-accent" />
          증빙 검토 체크리스트
        </h3>
        <span className="text-caption tabular-nums text-muted">
          {doneCount} / {rows.length}
        </span>
      </div>

      <table className="mt-3 w-full text-small">
        <thead>
          <tr className="bg-[#f1f4f9] text-muted">
            <th
              scope="col"
              className="rounded-l-lg px-3 py-1.5 text-left font-medium"
            >
              항목
            </th>
            <th
              scope="col"
              className="rounded-r-lg px-3 py-1.5 text-center font-medium"
            >
              검토 결과
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const resultText = row.done
              ? row.kind === "submit"
                ? "제출 완료"
                : "확인 완료"
              : row.kind === "submit"
                ? "미제출"
                : "확인 필요";
            const canToggle = editable && row.kind === "verify";
            return (
              <tr
                key={row.id}
                className="border-b border-line/70 last:border-0"
              >
                <td className="px-3 py-2">
                  <span className="flex items-center gap-2">
                    <span
                      aria-hidden="true"
                      className={`flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full text-white ${
                        row.done ? "bg-emerald-500" : "bg-amber-400"
                      }`}
                    >
                      {row.done ? (
                        <CheckIcon className="h-3 w-3" strokeWidth={3} />
                      ) : (
                        <span className="text-[10px] font-bold">!</span>
                      )}
                    </span>
                    {row.label}
                  </span>
                </td>
                <td className="px-3 py-2 text-center">
                  {canToggle ? (
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => toggle(row)}
                      title={
                        row.done
                          ? "눌러서 확인을 취소합니다."
                          : "눌러서 확인 완료로 처리합니다."
                      }
                      className={`rounded-md px-2 py-0.5 font-bold transition hover:brightness-95 disabled:opacity-50 ${
                        row.done
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-[#fff1d6] text-amber-700"
                      }`}
                    >
                      {resultText}
                    </button>
                  ) : (
                    <span
                      className={`font-bold ${row.done ? "text-emerald-700" : "text-amber-700"}`}
                    >
                      {resultText}
                    </span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {error && (
        <p
          role="alert"
          className="mt-2 rounded-lg bg-[#fdecee] px-3 py-2 text-caption font-medium text-up"
        >
          {error}
        </p>
      )}
      {editable && (
        <p className="mt-2 text-caption text-muted">
          확인 필요 항목을 눌러 검토 결과를 기록합니다.
        </p>
      )}
    </section>
  );
}
