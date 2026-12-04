import type { ActionResult } from "@/features/applications/types";

/** 발행(ISSUANCE)과 소각(REDEMPTION) 모두 Owner가 명세를 직접 승인한다. */
export type ApprovalKind = "ISSUANCE" | "REDEMPTION";

/** 서버가 확인을 마친 Owner 승인 기록 (OWNER_APPROVAL) */
export interface OwnerApproval {
  txHash: string;
  blockNumber: number;
  ownerAddress: string;
  submittedBy: string;
  submittedAt: string;
  verifiedAt: string;
}

export interface ManifestLine {
  accountNo: string;
  walletAddress: string;
  units: string;
}

export interface Manifest {
  kind: ApprovalKind;
  tokenAddress: string;
  /** 승인 총 좌수 */
  total: string;
  /** 주소 오름차순 */
  lines: ManifestLine[];
  /** 시연용 명세 해시. 실제는 keccak256(abi.encode(token, total, addresses, amounts)) */
  hash: string;
}

export interface OwnerApprovalView {
  kind: ApprovalKind;
  tokenAddress: string;
  ownerAddress: string;
  total: string;
  hash: string;
  lines: ManifestLine[];
  /** NOT_READY: 명세 확정 전, WAITING: 승인 대기, VERIFIED: 확인 완료 */
  state: "NOT_READY" | "WAITING" | "VERIFIED";
  approval?: OwnerApproval;
  /** 개발 환경에서만 채워진다. 시연용으로 통과하는 승인 해시 */
  demoTxHash?: string;
}

export type SubmitApproval = (txHash: string) => Promise<ActionResult>;
