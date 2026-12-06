import { useContext, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { AuthShell } from "@/features/auth/components/AuthShell";
import { LogoutButton } from "@/features/auth/components/LogoutButton";
import { isMockMode } from "@/shared/config/env";
import { Kv } from "@/features/projects/components/ui";
import { CompanyContext, type Company } from "./hooks/useCompany";
import { CompanyRegisterForm, CompanyStatus } from "./CompanyWorkspace";

const COMPANY_STATUS_LABEL: Record<Company["status"], string> = {
  APPROVED: "승인",
  PENDING: "승인 대기",
  REJECTED: "반려",
};

// 승인 전에는 사이드바 없이 이 화면만 보인다. 승인되면 기업 목록이 다시 받아지면서 업무 화면으로 바뀐다.
export function CompanyRegisterGate() {
  const { staleNotice } = useContext(CompanyContext);
  return (
    <AuthShell
      heading={
        <>
          소속 기업을
          <br />
          등록해 주세요.
        </>
      }
      lead="기업 등록 후 증권사 승인이 끝나면 투자계약증권 발행을 준비할 수 있어요."
      title="기업 등록"
      description="사업자등록번호와 기업명을 입력해 주세요."
      headerAction={<LogoutButton />}
      footer={null}
    >
      {staleNotice && (
        <p role="alert">
          선택했던 기업에 더 이상 접근할 수 없어요. 새로 등록하거나 소속을
          확인해 주세요.
        </p>
      )}
      <CompanyRegisterForm />
    </AuthShell>
  );
}

export function CompanyPendingGate({ company }: { company: Company }) {
  const { companies } = useContext(CompanyContext);
  const rejected = company.status === "REJECTED";
  return (
    <AuthShell
      heading={
        <>
          기업 승인을
          <br />
          기다리고 있어요.
        </>
      }
      lead="증권사가 기업 정보를 확인하면 사업을 등록할 수 있어요."
      title={rejected ? "기업 등록이 반려되었어요" : "승인 대기 중"}
      description={
        rejected
          ? "반려 사유를 확인하고 증빙을 보완한 뒤 재신청해 주세요."
          : "승인되면 업무 화면으로 바뀌어요. 상태를 직접 확인할 수도 있어요."
      }
      headerAction={<LogoutButton />}
      footer={
        <Link to="/companies">
          {companies.length > 1 ? "다른 기업 선택 · " : ""}기업 추가 등록
        </Link>
      }
    >
      <Kv
        rows={[
          ["기업명", company.name],
          ["상태", COMPANY_STATUS_LABEL[company.status]],
        ]}
      />
      <CompanyStatus
        key={company.companyId}
        company={company}
        statusLine={false}
      />
      {isMockMode && !rejected && <MockApprove companyId={company.companyId} />}
    </AuthShell>
  );
}

// 시연 전용. 실제 모드에서는 그리지 않고, mock 서버도 실제 모드 번들에 넣지 않으려고 누를 때 불러온다.
function MockApprove({ companyId }: { companyId: string }) {
  const client = useQueryClient();
  const [pending, setPending] = useState(false);
  const approve = async () => {
    setPending(true);
    try {
      const { decideMockCompany } = await import("@/shared/api/mock-issuer");
      decideMockCompany(companyId, "APPROVED");
      await client.invalidateQueries({ queryKey: ["companies"] });
    } finally {
      setPending(false);
    }
  };
  return (
    <button
      className="pg-btn"
      type="button"
      disabled={pending}
      onClick={() => void approve()}
    >
      증권사 승인 시뮬레이션 (데모)
    </button>
  );
}
