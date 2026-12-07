import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { issuerApi } from "@/shared/api/browser-auth";
import { allPages } from "@/shared/api/allPages";
import { unwrap } from "@/features/projects/api";
import { ErrorNote } from "@/features/projects/components/ui";
import {
  CompanyContext,
  selectedCompany,
  type Company,
} from "./hooks/useCompany";
import { LogoutButton } from "@/features/auth/components/LogoutButton";
import { CompanyPendingGate, CompanyRegisterGate } from "./CompanyEntry";

const COMPANY_PAGE_SIZE = 100;

export function CompanyGate({ children }: { children: ReactNode }) {
  const [id, setId] = useState("");
  const [skipAuto, setSkipAuto] = useState<string>();
  const [staleNotice, setStaleNotice] = useState(false);
  const [awaiting, setAwaiting] = useState<string>();
  const location = useLocation();
  const navigate = useNavigate();
  const client = useQueryClient();
  const query = useQuery({
    queryKey: ["companies"],
    queryFn: () =>
      allPages((page) =>
        unwrap(
          issuerApi.GET("/api/v1/companies", {
            params: { query: { page, size: COMPANY_PAGE_SIZE } },
          }),
        ),
      ),
  });
  const select = useCallback((companyId: string) => {
    setId(companyId);
    setSkipAuto(undefined);
    setStaleNotice(false);
  }, []);
  const forget = useCallback(
    (companyId: string) => {
      setId("");
      setSkipAuto(companyId);
      setStaleNotice(true);
      client.removeQueries({ queryKey: ["projects", companyId] });
      client.removeQueries({ queryKey: ["registration", companyId] });
      void client.invalidateQueries({ queryKey: ["companies"] });
      navigate("/companies", { replace: true });
    },
    [client, navigate],
  );
  const companies = query.data?.items;
  const selected = companies && selectedCompany(companies, id, skipAuto);
  // 고른 기업이 새로 받은 목록에서 빠지면(소속 해제) 404를 받은 것과 같게 복구한다.
  const shown = useRef<string>(undefined);
  useEffect(() => {
    const previous = shown.current;
    shown.current = selected?.companyId;
    if (
      previous &&
      companies &&
      !companies.some((company) => company.companyId === previous)
    )
      forget(previous);
  }, [companies, selected, forget]);
  if (query.isError)
    return (
      <>
        <ErrorNote error={query.error} />
        <button onClick={() => void query.refetch()}>다시 확인</button>
        <LogoutButton />
      </>
    );
  if (!companies) return <p>소속 기업을 확인하고 있어요.</p>;
  const onCompanyList = location.pathname === "/companies";
  if (!selected && companies.length && !onCompanyList)
    return <Navigate replace to="/companies" />;
  const pendingGate = entryGate(companies, selected, onCompanyList);
  // 승인 대기 게이트를 본 기업이 승인되면 자동으로 옮기지 않고 승인 화면을 보여 준다. 버튼을 눌러야 사업 등록으로 간다.
  if (pendingGate && selected && awaiting !== selected.companyId)
    setAwaiting(selected.companyId);
  const approvedNow =
    !pendingGate &&
    !onCompanyList &&
    awaiting !== undefined &&
    selected?.companyId === awaiting &&
    selected.status === "APPROVED";
  const gate =
    pendingGate ??
    (approvedNow ? (
      <CompanyPendingGate
        company={selected}
        onStart={() => {
          setAwaiting(undefined);
          navigate("/projects/new");
        }}
      />
    ) : null);
  if (!gate && awaiting !== undefined) setAwaiting(undefined);
  return (
    <CompanyContext.Provider
      value={{ companies, selected, select, forget, staleNotice }}
    >
      {gate ?? children}
    </CompanyContext.Provider>
  );
}

// 기업 목록 화면(/companies)은 다른 기업을 고르거나 더 등록하는 곳이라 승인 전 기업을 골랐어도 연다.
function entryGate(
  companies: Company[],
  selected: Company | undefined,
  onCompanyList: boolean,
) {
  if (!companies.length) return <CompanyRegisterGate />;
  if (selected && selected.status !== "APPROVED" && !onCompanyList)
    return <CompanyPendingGate company={selected} />;
  return null;
}
