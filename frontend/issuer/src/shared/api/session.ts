import { QueryClient } from "@tanstack/react-query";

export const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } },
});

const MENU_KEY = "issuer.menu";
const UPLOADED_DOCS_PREFIX = "issuer.docs.";

const isSessionKey = (key: string) =>
  key === MENU_KEY || key.startsWith(UPLOADED_DOCS_PREFIX);

// 다른 사용자로 바뀌어도 이전 사용자의 조회 결과·메뉴 위치·사업별 첨부 기록이 첫 화면에 보이지 않게 비운다.
export function clearIssuerSession() {
  queryClient.clear();
  const keys = Array.from({ length: sessionStorage.length }, (_, index) =>
    sessionStorage.key(index),
  );
  for (const key of keys) {
    if (key && isSessionKey(key)) sessionStorage.removeItem(key);
  }
}
