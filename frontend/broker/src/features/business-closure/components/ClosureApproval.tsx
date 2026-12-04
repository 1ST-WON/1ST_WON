import { useState } from "react";
import { OwnerApprovalPanel } from "@/features/owner-approval/components/OwnerApprovalPanel";
import type { OwnerApprovalView } from "@/features/owner-approval/types";
import { registerBurnApprovalAction } from "../actions";

/** 사업 종료 상세의 Owner 승인 영역. 승인 거래를 등록하면 서버가 확인한 뒤 소각을 실행한다. */
export function ClosureApproval({
  listingCode,
  view,
}: {
  listingCode: string;
  view: OwnerApprovalView;
}) {
  const [message, setMessage] = useState<string | null>(null);
  return (
    <section aria-label="Owner 승인">
      <h3 className="mb-3 text-lead font-bold">Owner 승인</h3>
      <OwnerApprovalPanel
        view={view}
        onSubmit={(txHash) => registerBurnApprovalAction(listingCode, txHash)}
        onDone={setMessage}
      />
      {message && (
        <p
          role="status"
          className="fixed bottom-6 right-6 z-50 max-w-[420px] rounded-xl bg-navy px-5 py-3 text-small font-medium text-white shadow-lift"
        >
          {message}
          <button
            type="button"
            onClick={() => setMessage(null)}
            className="ml-3 text-white/70 underline"
          >
            닫기
          </button>
        </p>
      )}
    </section>
  );
}
