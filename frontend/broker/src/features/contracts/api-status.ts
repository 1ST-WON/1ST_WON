import { UnknownStatusError } from "@/shared/api/status";
import type { ContractStatus } from "./types";

/** INVESTMENT_CONTRACT (03_STATUS_CODE): 버전마다 하나씩 있다. */
export type ApiContractStatus = "PROPOSED" | "ACCEPTED" | "SUPERSEDED";

export interface ApiContractVersion {
  version: number;
  status: ApiContractStatus;
}

const KNOWN: readonly string[] = ["PROPOSED", "ACCEPTED", "SUPERSEDED"];

/**
 * 계약 한 건(신청 하나의 모든 버전)을 웹 상태 하나로 바꾼다.
 * 백엔드는 버전별 상태만 주고, 웹은 계약 단위로 보여 주기 때문에 가장 높은 버전을 기준으로 한다.
 *
 * - 첫 버전이 PROPOSED          → OFFERED   (기업 검토 중)
 * - 가장 높은 버전이 ACCEPTED   → CONCLUDED (계약 체결 완료)
 * - 가장 높은 버전이 PROPOSED이고 앞선 버전이 있음 → CHANGING (변경 관리: 체결 뒤 새 조건 제시)
 *
 * 웹의 DRAFT(계약 작성 중)는 직원이 아직 제시하지 않은 임시 상태라 백엔드에는 없다.
 * 계약 행은 SEC-010(조건 제시)에서 PROPOSED로 만들어진다.
 */
export function contractStatusFromVersions(
  versions: readonly ApiContractVersion[],
): ContractStatus {
  if (versions.length === 0)
    throw new UnknownStatusError("투자계약", "(버전 없음)");
  for (const { status } of versions) {
    if (!KNOWN.includes(status))
      throw new UnknownStatusError("투자계약", status);
  }
  const latest = versions.reduce((a, b) => (b.version > a.version ? b : a));
  if (latest.status === "ACCEPTED") return "CONCLUDED";
  if (latest.status === "PROPOSED")
    return versions.length > 1 ? "CHANGING" : "OFFERED";
  // 가장 높은 버전이 SUPERSEDED면 더 새 버전이 없다는 뜻이라 데이터가 어긋난 것이다.
  throw new UnknownStatusError(
    "투자계약",
    `최신 버전(${latest.version})이 SUPERSEDED`,
  );
}
