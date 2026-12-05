import { isMockMode } from "@/shared/config/env";

const MOCK_COMPANY = { name: "(주)와튼온" };

// 명세에 소속 기업 조회 API가 없어 mock에서만 기업명을 보여 준다. 백엔드에 API가 생기면 이 훅에서 조회한다.
export function useCompany() {
  return isMockMode ? MOCK_COMPANY : undefined;
}
