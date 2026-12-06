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
import { CompanyContext, selectedCompany } from "./hooks/useCompany";
import { LogoutButton } from "@/features/auth/components/LogoutButton";

const COMPANY_PAGE_SIZE = 100;

export function CompanyGate({ children }: { children: ReactNode }) {
  const [id, setId] = useState("");
  const [skipAuto, setSkipAuto] = useState<string>();
  const [staleNotice, setStaleNotice] = useState(false);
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
  if (!selected && location.pathname !== "/companies")
    return <Navigate replace to="/companies" />;
  return (
    <CompanyContext.Provider
      value={{ companies, selected, select, forget, staleNotice }}
    >
      {children}
    </CompanyContext.Provider>
  );
}
