import { createContext, useContext, useEffect } from "react";
import type { components } from "@/shared/api/schema";
import { isNotFound } from "@/shared/api/errors";

export type Company =
  components["schemas"]["CompanyListResponse"]["items"][number];

// 소속 기업이 하나면 자동으로 고른다. 접근이 거절된 기업(skipAuto)은 자동으로만 다시 고르지 않고, 사용자가 직접 고를 수는 있다.
export function selectedCompany(
  companies: Company[],
  id: string,
  skipAuto?: string,
) {
  const chosen = companies.find((company) => company.companyId === id);
  if (chosen) return chosen;
  const [only] = companies;
  return companies.length === 1 && only.companyId !== skipAuto
    ? only
    : undefined;
}

export const CompanyContext = createContext<{
  companies: Company[];
  selected?: Company;
  select: (id: string) => void;
  forget: (id: string) => void;
  /** 선택했던 기업에 접근할 수 없게 되어 기업 선택으로 돌아왔다 */
  staleNotice: boolean;
}>({
  companies: [],
  select: () => undefined,
  forget: () => undefined,
  staleNotice: false,
});

export function useCompany() {
  return useContext(CompanyContext).selected;
}

// 선택한 기업으로 부른 API가 404면 소속이 바뀐 것이다. "사업이 없음"과 다르므로 선택을 지우고 기업 선택으로 보낸다.
export function useCompanyNotFound(
  companyId: string | undefined,
  ...errors: unknown[]
) {
  const { forget } = useContext(CompanyContext);
  const notFound = errors.some(isNotFound);
  useEffect(() => {
    if (companyId && notFound) forget(companyId);
  }, [companyId, notFound, forget]);
}
