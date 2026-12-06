import { currentIssuerSession, isIssuerSessionActive } from "./browser-auth";

export type IssuerSessionContext = { session: number };

// mutation의 onMutate에서 잡아 두고, 성공 콜백이 화면을 옮기거나 저장하기 직전에 같은 사용자의 살아 있는 세션인지 본다.
export function rememberIssuerSession(): IssuerSessionContext {
  return { session: currentIssuerSession() };
}

export function isSameIssuerSession(context: IssuerSessionContext | undefined) {
  return context !== undefined && isIssuerSessionActive(context.session);
}
