// 최초 권리 기재(batchMint) 수신 계좌의 적격성. 계좌관리기관·MTS가 보내 주는 계좌 상태를 담는다.
// 기본은 모든 계좌가 적격이며, 상태가 바뀐 계좌만 여기에 기록된다.
export type AccountState = "ACTIVE" | "RESTRICTED" | "CLOSED";

export interface AccountEligibility {
  /** 필수 claim과 isVerified 검증 여부 */
  kycVerified: boolean;
  status: AccountState;
}

const globalStore = globalThis as typeof globalThis & {
  __accountEligibility?: Map<string, AccountEligibility>;
};

function overrides(): Map<string, AccountEligibility> {
  globalStore.__accountEligibility ??= new Map();
  return globalStore.__accountEligibility;
}

export function eligibilityOf(accountNo: string): AccountEligibility {
  return overrides().get(accountNo) ?? { kycVerified: true, status: "ACTIVE" };
}

/** 계좌 상태 갱신 수신(계좌관리기관·MTS) */
export function updateEligibility(
  accountNo: string,
  input: Partial<AccountEligibility>,
): AccountEligibility {
  const next = { ...eligibilityOf(accountNo), ...input };
  overrides().set(accountNo, next);
  return next;
}

export interface RecipientFailure {
  accountNo: string;
  reasons: string[];
}

/** 수신자 전체를 확인한다. 한 명이라도 적격하지 않으면 배치 전체를 발행하지 않는다. */
export function checkRecipients(accountNos: string[]): RecipientFailure[] {
  const failures: RecipientFailure[] = [];
  for (const accountNo of accountNos) {
    const state = eligibilityOf(accountNo);
    const reasons: string[] = [];
    if (state.status !== "ACTIVE")
      reasons.push(
        state.status === "RESTRICTED" ? "거래 제한 계좌" : "해지된 계좌",
      );
    if (!state.kycVerified) reasons.push("필수 claim·isVerified 미충족");
    if (reasons.length > 0) failures.push({ accountNo, reasons });
  }
  return failures;
}
