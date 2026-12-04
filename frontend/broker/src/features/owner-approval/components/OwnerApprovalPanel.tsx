import { useState, useTransition } from "react";
import { formatKstDateTime } from "@/shared/lib/datetime";
import type { OwnerApprovalView, SubmitApproval } from "../types";

const panel = "rounded-xl border border-line bg-white px-5 py-4";

const COPY = {
  ISSUANCE: {
    title: "Owner 승인",
    manifest: "발행 명세",
    unit: "발행",
    submit: "승인 등록 후 발행 요청",
    waiting:
      "Owner가 아래 명세 해시를 자기 지갑으로 직접 승인한 뒤, 그 승인 거래의 해시를 등록하면 서버가 거래를 확인하고 Operator 계정으로 발행을 실행합니다.",
    notReady:
      "발행 명세를 확정하면 Owner 승인 대상이 정해집니다. 먼저 상단의 '발행 명세 확정'을 진행해 주세요.",
    done: "Owner 승인을 확인했고 발행 작업을 접수했습니다. 블록이 확정될 때까지 '처리 중'으로 표시됩니다.",
  },
  REDEMPTION: {
    title: "Owner 승인",
    manifest: "소각 명세",
    unit: "소각",
    submit: "승인 등록 후 소각 요청",
    waiting:
      "Owner가 아래 소각 명세 해시를 자기 지갑으로 직접 승인한 뒤, 그 승인 거래의 해시를 등록하면 서버가 거래를 확인하고 Operator 계정으로 소각을 실행합니다.",
    notReady:
      "소각 명세를 확정하면 Owner 승인 대상이 정해집니다. 먼저 상단의 '소각 명세 확정'을 진행해 주세요.",
    done: "Owner 승인을 확인했고 소각 작업을 접수했습니다. 소멸 대사를 마칠 때까지 '처리 중'으로 표시됩니다.",
  },
} as const;

function Field({
  label,
  value,
  mono,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="grid grid-cols-[130px_1fr] border-b border-line/70 text-small last:border-0">
      <dt className="bg-[#f4f6fa] px-3 py-2.5 text-muted">{label}</dt>
      <dd
        className={`break-all px-3 py-2.5 font-medium ${mono ? "tabular-nums" : ""}`}
      >
        {value}
      </dd>
    </div>
  );
}

export function OwnerApprovalPanel({
  view,
  onSubmit,
  onDone,
}: {
  view: OwnerApprovalView;
  onSubmit: SubmitApproval;
  onDone: (message: string) => void;
}) {
  const copy = COPY[view.kind];
  const [txHash, setTxHash] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const canSubmit =
    view.state === "WAITING" && txHash.trim() !== "" && !pending;

  function submit() {
    setError(null);
    startTransition(async () => {
      const result = await onSubmit(txHash.trim());
      if (result.ok) onDone(copy.done);
      else setError(result.message);
    });
  }

  return (
    <div className="grid items-start gap-4 xl:grid-cols-2">
      <section aria-label={copy.manifest} className={panel}>
        <h3 className="flex items-baseline gap-3 text-lead font-bold">
          {copy.manifest}
          <span className="text-small font-normal text-muted">
            {view.lines.length}개 주소 · 합계{" "}
            {Number(view.total).toLocaleString("ko-KR")}좌
          </span>
        </h3>
        <dl className="mt-3">
          <Field label="토큰 컨트랙트" value={view.tokenAddress} mono />
          <Field label="Owner 주소" value={view.ownerAddress} mono />
          <Field
            label="명세 해시"
            value={view.state === "NOT_READY" ? "-" : view.hash}
            mono
          />
        </dl>
        <div className="mt-3 max-h-[260px] overflow-y-auto">
          <table className="w-full text-small">
            <thead className="sticky top-0 bg-[#f1f4f9] text-muted">
              <tr>
                <th scope="col" className="px-3 py-2 text-left font-medium">
                  지갑 주소 (오름차순)
                </th>
                <th scope="col" className="px-3 py-2 text-left font-medium">
                  계좌번호
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  {copy.unit} 좌수
                </th>
              </tr>
            </thead>
            <tbody>
              {view.lines.map((line) => (
                <tr
                  key={line.walletAddress}
                  className="border-b border-line/70 last:border-0"
                >
                  <td className="px-3 py-2 tabular-nums">
                    {line.walletAddress.slice(0, 10)}…
                    {line.walletAddress.slice(-6)}
                  </td>
                  <td className="px-3 py-2 tabular-nums">{line.accountNo}</td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {Number(line.units).toLocaleString("ko-KR")}좌
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-caption text-muted">
          주소별 수량은 합산해 주소 오름차순으로 정렬합니다. 해시와 주소는
          시연용 값이며 실제 체인 값이 아닙니다.
        </p>
      </section>

      <section aria-label="Owner 승인 상태" className={panel}>
        <h3 className="text-lead font-bold">{copy.title} 상태</h3>
        {view.state === "NOT_READY" && (
          <p className="mt-3 rounded-xl bg-[#f4f6fa] px-4 py-3 text-small text-muted">
            {copy.notReady}
          </p>
        )}

        {view.state === "WAITING" && (
          <div className="mt-3">
            <p className="rounded-xl bg-brand-soft px-4 py-3 text-small">
              {copy.waiting}
            </p>
            <p className="mt-2 text-caption text-muted">
              Owner 개인키는 서버에 없습니다. 이 화면은 Owner가 보낸 승인 거래의
              해시만 등록합니다.
            </p>
            <label className="mt-4 flex flex-col gap-1.5 text-small font-bold">
              Owner 승인 거래 해시
              <input
                type="text"
                value={txHash}
                spellCheck={false}
                autoComplete="off"
                placeholder="0x로 시작하는 64자리 16진수"
                onChange={(event) => {
                  setTxHash(event.target.value);
                  setError(null);
                }}
                className="h-11 rounded-xl border border-line bg-[#f4f7fb] px-3 text-small font-normal tabular-nums outline-none focus:border-brand focus:bg-white"
              />
            </label>
            {error && (
              <p
                role="alert"
                className="mt-3 rounded-xl bg-[#fdecee] px-4 py-2.5 text-small font-medium text-up"
              >
                {error}
              </p>
            )}
            <div className="mt-4 flex gap-2">
              {view.demoTxHash && (
                <button
                  type="button"
                  onClick={() => {
                    setTxHash(view.demoTxHash ?? "");
                    setError(null);
                  }}
                  className="h-11 rounded-xl border border-dashed border-brand/50 px-4 text-small font-bold text-brand hover:bg-brand-soft"
                >
                  시연용 값 채우기
                </button>
              )}
              <button
                type="button"
                onClick={submit}
                disabled={!canSubmit}
                className="h-11 flex-1 rounded-xl bg-accent text-body font-bold text-white transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {pending ? "확인 중…" : copy.submit}
              </button>
            </div>
          </div>
        )}

        {view.state === "VERIFIED" && view.approval && (
          <dl className="mt-3">
            <Field label="승인 상태" value="확인 완료 (VERIFIED)" />
            <Field label="승인 거래 해시" value={view.approval.txHash} mono />
            <Field
              label="승인 블록"
              value={`#${view.approval.blockNumber.toLocaleString("ko-KR")}`}
              mono
            />
            <Field
              label="승인자(Owner)"
              value={view.approval.ownerAddress}
              mono
            />
            <Field label="등록자" value={view.approval.submittedBy} />
            <Field
              label="확인 일시"
              value={formatKstDateTime(view.approval.verifiedAt)}
            />
          </dl>
        )}
      </section>
    </div>
  );
}
