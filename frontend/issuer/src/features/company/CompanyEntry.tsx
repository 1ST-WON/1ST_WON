import { useContext, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { AuthShell } from "@/features/auth/components/AuthShell";
import { LogoutButton } from "@/features/auth/components/LogoutButton";
import { isMockMode } from "@/shared/config/env";
import { ErrorNote, Kv } from "@/features/projects/components/ui";
import { CompanyContext, type Company } from "./hooks/useCompany";
import {
  useRegistrationStatus,
  useRetryRegistration,
} from "./hooks/useRegistration";
import { CompanyDocuments } from "./CompanyDocuments";
import { CompanyRegisterForm } from "./CompanyWorkspace";

const STEPS = ["기업 정보", "증빙 서류", "증권사 검토"] as const;
const ALL_DONE = STEPS.length + 1;

// current 단계가 진행 중이고 앞 단계는 끝난 것으로 보여 준다.
function Steps({ current }: { current: number }) {
  return (
    <ol
      aria-label="진행 단계"
      className="pg-row"
      style={{ listStyle: "none", padding: 0 }}
    >
      {STEPS.map((label, index) => {
        const step = index + 1;
        const state =
          step < current ? "완료" : step === current ? "진행 중" : "대기";
        return (
          <li key={label} aria-current={step === current ? "step" : undefined}>
            {step}. {label} <span className="pg-hint">({state})</span>
          </li>
        );
      })}
    </ol>
  );
}

const lastCheckedLabel = (updatedAt: number) =>
  new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).format(updatedAt);

// 승인 전에는 사이드바 없이 이 화면만 보인다.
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
      description="기업 정보를 입력해 주세요."
      headerAction={<LogoutButton />}
      footer={null}
    >
      <Steps current={1} />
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

const COPY = {
  PENDING: {
    heading: "증권사가 기업을 검토하고 있어요.",
    title: "승인 대기 중",
    description: "증빙 서류를 첨부해 두면 검토가 빨라져요.",
  },
  REJECTED: {
    heading: "기업 등록이 반려되었어요.",
    title: "기업 등록이 반려되었어요",
    description: "반려 사유를 확인하고 증빙을 보완한 뒤 다시 신청해 주세요.",
  },
  APPROVED: {
    heading: "기업 승인이 완료됐어요.",
    title: "승인이 완료됐어요",
    description: "이제 사업을 등록할 수 있어요.",
  },
} as const;

export function CompanyPendingGate({
  company,
  onStart,
}: {
  company: Company;
  onStart?: () => void;
}) {
  const { companies } = useContext(CompanyContext);
  const copy = COPY[company.status];
  return (
    <AuthShell
      heading={copy.heading}
      lead="증권사가 기업 정보를 확인하면 사업을 등록할 수 있어요."
      title={copy.title}
      description={copy.description}
      headerAction={<LogoutButton />}
      footer={
        <Link to="/companies">
          {companies.length > 1 ? "다른 기업 선택 · " : ""}기업 추가 등록
        </Link>
      }
    >
      <Steps
        current={
          company.status === "APPROVED"
            ? ALL_DONE
            : company.status === "REJECTED"
              ? 2
              : 3
        }
      />
      <Kv rows={[["기업명", company.name]]} />
      {company.status === "APPROVED" ? (
        <button className="pg-btn primary" type="button" onClick={onStart}>
          사업 등록 시작하기 →
        </button>
      ) : (
        <ReviewPanel key={company.companyId} company={company} />
      )}
    </AuthShell>
  );
}

function ReviewPanel({ company }: { company: Company }) {
  const rejected = company.status === "REJECTED";
  const { query, refresh } = useRegistrationStatus(company);
  const retry = useRetryRegistration(company.companyId, () => undefined);
  return (
    <>
      <CompanyDocuments companyId={company.companyId} />
      {rejected ? (
        <>
          {query.data?.reason && (
            <p role="note">반려 사유: {query.data.reason}</p>
          )}
          <button
            className="pg-btn primary"
            type="button"
            disabled={retry.isPending}
            onClick={() => retry.mutate()}
          >
            정보 수정 후 다시 신청
          </button>
        </>
      ) : (
        <>
          <p role="status">증권사가 검토하고 있어요</p>
          <button
            className="pg-btn"
            type="button"
            onClick={() => void refresh()}
          >
            검토 결과 새로고침
          </button>
          {query.dataUpdatedAt > 0 && (
            <p className="pg-hint">
              마지막 확인 {lastCheckedLabel(query.dataUpdatedAt)}
            </p>
          )}
        </>
      )}
      {[query.error, retry.error].map(
        (error, i) => error && <ErrorNote key={i} error={error} />,
      )}
      {isMockMode && !rejected && <MockApprove companyId={company.companyId} />}
    </>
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
