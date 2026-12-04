// Owner 승인 명세(발행·소각) 구성과 시연용 검증.
// 명세는 주소별 수량을 합산해 주소 오름차순으로 정렬하고, 그 내용으로 해시를 만든다.
// 시연용이라 해시·승인 거래는 실제 체인 값이 아니다. 실제 연동 시 이 파일을 백엔드 응답(SEC-054, SEC-055)으로 바꾼다.
import {
  addressOf,
  mockHash,
  blockNumberOf,
} from "@/features/token-issuance/chain";
import type { ApprovalKind, Manifest, ManifestLine } from "./types";

export const TX_HASH_PATTERN = /^0x[0-9a-fA-F]{64}$/;

export function ownerAddressOf(productNo: string): string {
  return addressOf(`owner:${productNo}`);
}

/** 계좌별 수량으로 명세를 만든다. 같은 계좌가 여러 번 나오면 합산한다. */
export function buildManifest(input: {
  kind: ApprovalKind;
  tokenAddress: string;
  entries: Array<{ accountNo: string; units: string }>;
}): Manifest {
  const sums = new Map<string, bigint>();
  for (const entry of input.entries) {
    sums.set(
      entry.accountNo,
      (sums.get(entry.accountNo) ?? BigInt(0)) + BigInt(entry.units),
    );
  }
  const lines: ManifestLine[] = [...sums.entries()]
    .map(([accountNo, units]) => ({
      accountNo,
      walletAddress: addressOf(accountNo),
      units: units.toString(),
    }))
    .sort((a, b) => a.walletAddress.localeCompare(b.walletAddress));
  const total = lines
    .reduce((sum, line) => sum + BigInt(line.units), BigInt(0))
    .toString();
  const canonical = [
    input.kind,
    input.tokenAddress,
    total,
    ...lines.map((l) => `${l.walletAddress}:${l.units}`),
  ].join("|");
  return {
    kind: input.kind,
    tokenAddress: input.tokenAddress,
    total,
    lines,
    hash: mockHash(`manifest:${canonical}`, 64),
  };
}

/** 이 명세를 Owner가 승인했을 때 나오는 시연용 거래 해시 */
export function expectedApprovalTxHash(manifest: Manifest): string {
  return mockHash(`owner-approval:${manifest.hash}`, 64);
}

export type ApprovalCheck =
  | { ok: true; blockNumber: number }
  | { ok: false; code: "ISSUE-005" | "REDEEM-003"; message: string };

/**
 * 등록한 승인 거래를 확인한다(시연용).
 * 실제로는 정규 확정 블록, 발신자(Owner), 대상 컨트랙트, 호출 데이터(명세 해시), 승인 상태를 확인한다.
 */
export function verifyApprovalTx(
  manifest: Manifest,
  txHash: string,
): ApprovalCheck {
  const code = manifest.kind === "ISSUANCE" ? "ISSUE-005" : "REDEEM-003";
  if (!TX_HASH_PATTERN.test(txHash)) {
    return {
      ok: false,
      code,
      message:
        "거래 해시 형식이 올바르지 않습니다. 0x로 시작하는 64자리 16진수를 입력해 주세요.",
    };
  }
  if (txHash.toLowerCase() !== expectedApprovalTxHash(manifest).toLowerCase()) {
    return {
      ok: false,
      code,
      message:
        manifest.kind === "ISSUANCE"
          ? "Owner 승인을 검증하지 못했습니다. 승인 거래의 발신자·대상·명세 해시가 확정된 발행 명세와 일치하지 않습니다."
          : "소각 명세와 승인 거래가 일치하지 않습니다. 승인 거래의 명세 해시가 확정된 소각 명세와 다릅니다.",
    };
  }
  return {
    ok: true,
    blockNumber: blockNumberOf(`owner-approval:${manifest.hash}`),
  };
}
