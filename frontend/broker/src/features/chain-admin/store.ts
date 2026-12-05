// 종목 등록·컨트랙트·투자자 신원·체인 작업 저장소(Mock).
// 실제 연동 시 이 파일의 함수를 API SEC-042~044·048~053과 BC-010·011 호출로 바꾼다.
import { closureOf } from "@/features/business-closure/store";
import { listingByApplication } from "@/features/listing-support/store";
import { SEED_SETTLED_APPLICATIONS } from "@/features/subscriptions/store";
import { updateEligibility } from "@/features/token-issuance/eligibility";
import {
  addressOf,
  blockNumberOf,
  mockHash,
  shorten,
  tokenAddressOf,
} from "@/features/token-issuance/chain";
import {
  ledgerOf,
  searchIssuances,
  type IssueRow,
} from "@/features/token-issuance/store";
import type {
  ApiLifecycleStatus,
  ApiTradingStatus,
} from "@/features/listing-support/api-status";
import type {
  ChainOperation,
  ChainRegistration,
  IdentityRecord,
  OperationType,
  SecurityRecord,
  SecurityView,
  Verification,
  WalletBinding,
} from "./types";

export class ChainAdminError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;
const TX_HASH = /^0x[0-9a-fA-F]{64}$/;
const SYSTEM = "시스템";
const HOUR = 3_600_000;

interface State {
  securities: Map<string, SecurityRecord>;
  registrations: Map<string, ChainRegistration>;
  verifications: Map<string, Verification>;
  wallets: Map<string, WalletBinding>;
  identities: Map<string, IdentityRecord>;
  operations: ChainOperation[];
  seeded: boolean;
}

const globalStore = globalThis as typeof globalThis & {
  __chainAdminV1?: State;
};

function state(): State {
  globalStore.__chainAdminV1 ??= {
    securities: new Map(),
    registrations: new Map(),
    verifications: new Map(),
    wallets: new Map(),
    identities: new Map(),
    operations: [],
    seeded: false,
  };
  const current = globalStore.__chainAdminV1;
  if (!current.seeded) {
    current.seeded = true;
    seed(current);
  }
  return current;
}

export const OPERATOR_ADDRESS = addressOf("operator");

function nonceOf(seed: string): number {
  return 100 + (Number.parseInt(mockHash(seed, 6).slice(2), 16) % 900);
}

/** 시연 데이터: 이미 발행이 끝난 종목은 등록·검증·신원 등록이 모두 끝난 상태로 시작한다. */
function seed(current: State) {
  const rows = searchIssuances({ page: 1, size: 100 }).items.filter((item) =>
    SEED_SETTLED_APPLICATIONS.includes(item.application.id),
  );
  for (const row of rows) seedOne(current, row);
}

function seedOne(
  current: State,
  row: ReturnType<typeof searchIssuances>["items"][number],
) {
  const { issuance } = row;
  const at = issuance.readyAt;
  const productNo = issuance.productNo;
  const code =
    listingByApplication(issuance.applicationId)?.code ??
    `STO${productNo.slice(-4)}`;
  current.securities.set(productNo, {
    productNo,
    securityCode: code,
    name: row.application.project.title,
    createdAt: at,
    createdBy: SYSTEM,
  });
  const operationId = `OP-REG-${productNo.slice(-4)}`;
  const token = tokenAddressOf(productNo);
  current.registrations.set(productNo, {
    productNo,
    status: "VERIFIED",
    factorySalt: mockHash(`salt:${productNo}`, 64),
    tokenAddress: token,
    contractAddresses: [
      addressOf(`identity-registry:${productNo}`),
      addressOf(`compliance:${productNo}`),
    ],
    creationTxHash: mockHash(`create:${productNo}`, 64),
    setupTxHashes: [
      mockHash(`setup1:${productNo}`, 64),
      mockHash(`setup2:${productNo}`, 64),
    ],
    verifiedBlockHash: mockHash(`verified:${productNo}`, 64),
    registeredAt: at,
    registeredBy: SYSTEM,
    operationId,
  });
  current.operations.push(
    registrationOperation(
      operationId,
      productNo,
      mockHash(`create:${productNo}`, 64),
      at,
      "COMPLETED",
    ),
  );
  for (const entry of ledgerOf(issuance)) {
    current.verifications.set(entry.accountNo, {
      recordId: `VR-${entry.accountNo.slice(-9)}`,
      status: "VERIFIED",
      verificationType: "모의 투자자 검증",
      at,
      by: SYSTEM,
    });
    current.wallets.set(entry.accountNo, {
      walletAddress: addressOf(entry.accountNo),
      status: "ACTIVE",
      at,
      by: SYSTEM,
    });
    current.identities.set(`${productNo}:${entry.accountNo}`, {
      status: "REGISTERED",
      operationId: `OP-ID-${entry.accountNo.slice(-9)}`,
      at,
      by: SYSTEM,
    });
  }
  // 시연 데이터: 제출 결과가 불명확해 보류된 작업(교체 시도 → 결과 불명)을 화면에서 볼 수 있게 한다.
  const demoAt = new Date(Date.parse(at) + 6 * HOUR).toISOString();
  current.operations.push({
    operationId: `OP-DEMO-HOLD-${productNo.slice(-4)}`,
    type: "EXECUTION",
    productNo,
    phase: "TRANSFER",
    status: "ON_HOLD",
    failureCode: "BC-005",
    startedAt: demoAt,
    attempts: [
      {
        attemptId: "A1",
        nonce: 42,
        signerAddress: OPERATOR_ADDRESS,
        status: "REPLACED",
        txHash: mockHash(`demo-a1:${productNo}`, 64),
        submittedAt: demoAt,
        receiptStatus: null,
        note: "수수료를 올려 같은 nonce로 교체했습니다.",
      },
      {
        attemptId: "A2",
        nonce: 42,
        signerAddress: OPERATOR_ADDRESS,
        status: "UNKNOWN",
        txHash: mockHash(`demo-a2:${productNo}`, 64),
        submittedAt: new Date(Date.parse(demoAt) + 60_000).toISOString(),
        receiptStatus: null,
        note: "시연 데이터: 전송 후 응답이 없어 기존 해시로 결과를 조회해야 합니다.",
      },
    ],
  });
}

function registrationOperation(
  operationId: string,
  productNo: string,
  txHash: string,
  at: string,
  status: "COMPLETED" | "FAILED",
  failureCode?: string,
): ChainOperation {
  const ok = status === "COMPLETED";
  return {
    operationId,
    type: "REGISTRATION",
    productNo,
    phase: "REGISTER",
    status,
    failureCode,
    startedAt: at,
    attempts: [
      {
        attemptId: "A1",
        nonce: nonceOf(operationId),
        signerAddress: OPERATOR_ADDRESS,
        status: ok ? "FINALIZED" : "REJECTED",
        txHash,
        submittedAt: at,
        receiptStatus: ok ? 1 : null,
        blockNumber: ok ? blockNumberOf(operationId) : undefined,
        blockHash: ok ? mockHash(`block:${operationId}`, 64) : undefined,
        note: ok ? undefined : "컨트랙트 검증에 실패해 제출하지 않았습니다.",
      },
    ],
  };
}

// ── 종목 ───────────────────────────────────────────────────

export interface SecurityRow {
  issue: IssueRow;
  record?: SecurityRecord;
  registration?: ChainRegistration;
  view: SecurityView;
}

function viewOf(
  issue: IssueRow,
  record: SecurityRecord | undefined,
  registration: ChainRegistration | undefined,
): SecurityView {
  const listing = listingByApplication(issue.issuance.applicationId);
  const closure = listing ? closureOf(listing.code) : undefined;
  let lifecycleStatus: ApiLifecycleStatus = "PREPARING";
  if (closure) {
    lifecycleStatus =
      closure.status === "CLOSED"
        ? "EXTINGUISHED"
        : closure.status === "PROCESSING" || closure.status === "MISMATCH"
          ? "REDEEMING"
          : "CLOSING";
  } else if (issue.issuance.status === "ISSUED") lifecycleStatus = "ISSUED";
  else if (issue.issuance.status === "ISSUING") lifecycleStatus = "ISSUING";
  else if (registration?.status === "VERIFIED")
    lifecycleStatus = "READY_FOR_ISSUANCE";
  // 사업 종료가 시작되면 거래 상태는 곧바로 CLOSED가 되고 되돌리지 않는다(03_STATUS_CODE).
  let tradingStatus: ApiTradingStatus = "NOT_OPEN";
  if (closure) tradingStatus = "CLOSED";
  else if (listing?.status === "TRADABLE") tradingStatus = "OPEN";
  else if (listing?.status === "RESTRICTED") tradingStatus = "SUSPENDED";
  else if (listing?.status === "CLOSED") tradingStatus = "CLOSED";
  return {
    record,
    lifecycleStatus,
    tradingStatus,
    version: record ? 1 + (registration ? 1 : 0) : 0,
  };
}

export function listSecurities(): SecurityRow[] {
  const current = state();
  return searchIssuances({ page: 1, size: 1000 }).items.map((issue) => {
    const record = current.securities.get(issue.issuance.productNo);
    const registration = current.registrations.get(issue.issuance.productNo);
    return {
      issue,
      record,
      registration,
      view: viewOf(issue, record, registration),
    };
  });
}

export function getSecurity(productNo: string): SecurityRow | null {
  return (
    listSecurities().find(
      (row) => row.issue.issuance.productNo === productNo,
    ) ?? null
  );
}

function mustIssue(productNo: string): IssueRow {
  const row = searchIssuances({ page: 1, size: 1000 }).items.find(
    (item) => item.issuance.productNo === productNo,
  );
  if (!row)
    throw new ChainAdminError("COMMON-004", "대상 상품을 찾을 수 없습니다.");
  return row;
}

/** API SEC-042: 승인된 공모의 업무 종목을 만든다. 종목당 1회다. */
export function createSecurity(
  productNo: string,
  input: { securityCode: string; name: string },
  actor: string,
  nowIso: string,
) {
  const current = state();
  const row = mustIssue(productNo);
  const securityCode = input.securityCode.trim().toUpperCase();
  const name = input.name.trim();
  if (!/^[A-Z0-9]{3,20}$/.test(securityCode))
    throw new ChainAdminError(
      "COMMON-001",
      "종목코드는 영문 대문자와 숫자 3~20자로 입력해 주세요.",
    );
  if (name === "" || name.length > 100)
    throw new ChainAdminError(
      "COMMON-001",
      "종목명을 100자 이내로 입력해 주세요.",
    );
  if (current.securities.has(productNo))
    throw new ChainAdminError("COMMON-005", "이미 종목이 만들어진 상품입니다.");
  if (
    [...current.securities.values()].some(
      (item) => item.securityCode === securityCode,
    )
  ) {
    throw new ChainAdminError("COMMON-005", "이미 사용 중인 종목코드입니다.");
  }
  current.securities.set(productNo, {
    productNo,
    securityCode,
    name: name || row.application.project.title,
    createdAt: nowIso,
    createdBy: actor,
  });
}

function parseList(text: string): string[] {
  return text
    .split(/[\s,]+/)
    .map((item) => item.trim())
    .filter((item) => item !== "");
}

/**
 * API SEC-043: Owner가 직접 배포·설정한 컨트랙트를 등록한다. Owner 개인키는 서버에 없다.
 * 형식이 틀리면 바로 거절하고, 서버의 검증(토큰 주소 대조)에 실패하면 접수 뒤 실패(FAILED)로 남는다(비동기 처리).
 */
export function registerChain(
  productNo: string,
  input: {
    factorySalt: string;
    tokenAddress: string;
    contractAddresses: string;
    creationTxHash: string;
    setupTxHashes: string;
  },
  actor: string,
  nowIso: string,
) {
  const current = state();
  mustIssue(productNo);
  if (!current.securities.has(productNo))
    throw new ChainAdminError(
      "COMMON-007",
      "먼저 업무 종목을 만들어야 합니다.",
    );
  if (current.registrations.get(productNo)?.status === "VERIFIED")
    throw new ChainAdminError("TOKEN-001", "이미 등록된 컨트랙트입니다.");
  const factorySalt = input.factorySalt.trim();
  const tokenAddress = input.tokenAddress.trim();
  const contractAddresses = parseList(input.contractAddresses);
  const creationTxHash = input.creationTxHash.trim();
  const setupTxHashes = parseList(input.setupTxHashes);
  if (factorySalt === "")
    throw new ChainAdminError("COMMON-001", "factorySalt를 입력해 주세요.");
  if (!ADDRESS.test(tokenAddress))
    throw new ChainAdminError(
      "COMMON-001",
      "토큰 주소 형식이 올바르지 않습니다. 0x로 시작하는 40자리 16진수를 입력해 주세요.",
    );
  if (
    contractAddresses.length === 0 ||
    contractAddresses.some((item) => !ADDRESS.test(item))
  ) {
    throw new ChainAdminError(
      "COMMON-001",
      "컨트랙트 주소를 한 개 이상, 형식에 맞게 입력해 주세요(쉼표 또는 줄바꿈으로 구분).",
    );
  }
  if (!TX_HASH.test(creationTxHash))
    throw new ChainAdminError(
      "COMMON-001",
      "생성 거래 해시 형식이 올바르지 않습니다.",
    );
  if (setupTxHashes.some((item) => !TX_HASH.test(item)))
    throw new ChainAdminError(
      "COMMON-001",
      "설정 거래 해시 형식이 올바르지 않습니다.",
    );

  const operationId = `OP-REG-${productNo.slice(-4)}-${current.operations.length + 1}`;
  const verified =
    tokenAddress.toLowerCase() === tokenAddressOf(productNo).toLowerCase();
  const failureCode = verified ? undefined : "TOKEN-002";
  current.registrations.set(productNo, {
    productNo,
    status: verified ? "VERIFIED" : "FAILED",
    factorySalt,
    tokenAddress,
    contractAddresses,
    creationTxHash,
    setupTxHashes,
    verifiedBlockHash: verified
      ? mockHash(`verified:${productNo}:${nowIso}`, 64)
      : undefined,
    failureCode,
    registeredAt: nowIso,
    registeredBy: actor,
    operationId,
  });
  current.operations.push(
    registrationOperation(
      operationId,
      productNo,
      creationTxHash,
      nowIso,
      verified ? "COMPLETED" : "FAILED",
      failureCode,
    ),
  );
}

// ── 투자자 ─────────────────────────────────────────────────

export interface InvestorRow {
  accountNo: string;
  investorName: string;
  units: string;
  verification?: Verification;
  wallet?: WalletBinding;
  identity?: IdentityRecord;
}

export function listInvestors(productNo: string): InvestorRow[] {
  const current = state();
  const row = mustIssue(productNo);
  return ledgerOf(row.issuance).map((entry) => ({
    accountNo: entry.accountNo,
    investorName: entry.investorName,
    units: entry.units,
    verification: current.verifications.get(entry.accountNo),
    wallet: current.wallets.get(entry.accountNo),
    identity: current.identities.get(`${productNo}:${entry.accountNo}`),
  }));
}

function mustAccount(productNo: string, accountNo: string) {
  const row = mustIssue(productNo);
  if (!ledgerOf(row.issuance).some((entry) => entry.accountNo === accountNo)) {
    throw new ChainAdminError(
      "COMMON-004",
      "이 상품의 투자자 계좌가 아닙니다.",
    );
  }
}

/** API SEC-048: 모의 투자자 검증. 실제 KYC가 아니다. 결과는 발행 수신자 적격성(claim)에 반영된다. */
export function verifyInvestor(
  productNo: string,
  accountNo: string,
  input: { outcome: string; verificationType: string; expiresAt: string },
  actor: string,
  nowIso: string,
) {
  const current = state();
  mustAccount(productNo, accountNo);
  const outcome = input.outcome.trim().toUpperCase();
  if (outcome !== "VERIFIED" && outcome !== "REJECTED")
    throw new ChainAdminError(
      "COMMON-001",
      "검증 결과는 VERIFIED 또는 REJECTED로 입력해 주세요.",
    );
  let expiresAt: string | undefined;
  if (input.expiresAt.trim() !== "") {
    const parsed = Date.parse(input.expiresAt.trim());
    if (Number.isNaN(parsed) || parsed <= Date.parse(nowIso))
      throw new ChainAdminError(
        "COMMON-001",
        "만료일은 지금보다 뒤의 날짜(예: 2027-12-31)로 입력해 주세요.",
      );
    expiresAt = new Date(parsed).toISOString();
  }
  current.verifications.set(accountNo, {
    recordId: `VR-${accountNo.slice(-9)}-${current.verifications.size + 1}`,
    status: outcome,
    verificationType: input.verificationType.trim() || "모의 투자자 검증",
    expiresAt,
    at: nowIso,
    by: actor,
  });
  // 검증이 거절되면 발행 수신자 적격성에서 빠진다(claim 미충족).
  updateEligibility(accountNo, { kycVerified: outcome === "VERIFIED" });
}

/** API SEC-049: 계좌에 데모 지갑 주소를 매핑한다. 키 소재는 저장하지 않는다. */
export function bindWallet(
  productNo: string,
  accountNo: string,
  input: { walletAddress: string },
  actor: string,
  nowIso: string,
) {
  const current = state();
  mustAccount(productNo, accountNo);
  const walletAddress = input.walletAddress.trim();
  if (!ADDRESS.test(walletAddress))
    throw new ChainAdminError(
      "COMMON-001",
      "지갑 주소 형식이 올바르지 않습니다. 0x로 시작하는 40자리 16진수를 입력해 주세요.",
    );
  if (
    [...current.wallets.entries()].some(
      ([key, value]) =>
        key !== accountNo &&
        value.status === "ACTIVE" &&
        value.walletAddress.toLowerCase() === walletAddress.toLowerCase(),
    )
  ) {
    throw new ChainAdminError(
      "COMMON-005",
      "이미 다른 계좌에 매핑된 주소입니다.",
    );
  }
  // 주소 소유 검증(시연): 서버가 이 계좌용으로 준비한 데모 주소만 받는다.
  if (walletAddress.toLowerCase() !== addressOf(accountNo).toLowerCase()) {
    throw new ChainAdminError(
      "COMMON-007",
      "주소 소유를 확인하지 못했습니다. 이 계좌에 준비된 데모 주소를 입력해 주세요.",
    );
  }
  current.wallets.set(accountNo, {
    walletAddress,
    status: "ACTIVE",
    at: nowIso,
    by: actor,
  });
}

export function demoWalletOf(accountNo: string): string {
  return addressOf(accountNo);
}

/** API SEC-044: 검증된 투자자의 데모 주소를 종목의 신원 레지스트리에 등록한다. */
export function registerIdentity(
  productNo: string,
  accountNo: string,
  actor: string,
  nowIso: string,
) {
  const current = state();
  mustAccount(productNo, accountNo);
  if (current.registrations.get(productNo)?.status !== "VERIFIED") {
    throw new ChainAdminError(
      "COMMON-007",
      "컨트랙트 등록이 확인된 종목만 신원을 등록할 수 있습니다.",
    );
  }
  const key = `${productNo}:${accountNo}`;
  if (current.identities.get(key)?.status === "REGISTERED")
    throw new ChainAdminError("COMMON-005", "이미 신원이 등록된 계좌입니다.");
  if (current.verifications.get(accountNo)?.status !== "VERIFIED")
    throw new ChainAdminError(
      "IDENTITY-002",
      "투자자 검증이 완료된 계좌만 신원을 등록할 수 있습니다.",
    );
  if (current.wallets.get(accountNo)?.status !== "ACTIVE")
    throw new ChainAdminError(
      "IDENTITY-001",
      "지갑 주소가 매핑되지 않은 계좌입니다.",
    );
  const operationId = `OP-ID-${accountNo.slice(-9)}`;
  const txHash = mockHash(`identity:${key}`, 64);
  current.identities.set(key, {
    status: "REGISTERED",
    operationId,
    at: nowIso,
    by: actor,
  });
  current.operations.push({
    operationId,
    type: "IDENTITY",
    productNo,
    phase: "REGISTER",
    status: "COMPLETED",
    startedAt: nowIso,
    attempts: [
      {
        attemptId: "A1",
        nonce: nonceOf(operationId),
        signerAddress: OPERATOR_ADDRESS,
        status: "FINALIZED",
        txHash,
        submittedAt: nowIso,
        receiptStatus: 1,
        blockNumber: blockNumberOf(operationId),
        blockHash: mockHash(`block:${operationId}`, 64),
      },
    ],
  });
}

/**
 * 발행 명세를 확정하기 전의 선행 조건(03_STATUS_CODE·API SEC-019): 업무 종목, 확인된 컨트랙트 등록,
 * 모든 수신 투자자의 지갑 매핑과 신원 등록. 하나라도 빠지면 발행 작업을 만들지 않는다.
 * 발행 저장소가 이 저장소를 부르면 순환 참조가 되므로, 서버 액션이 발행 전에 먼저 호출한다.
 */
export function assertIssuanceReady(productNo: string) {
  const current = state();
  const row = mustIssue(productNo);
  if (!current.securities.has(productNo)) {
    throw new ChainAdminError(
      "COMMON-007",
      "업무 종목이 아직 없습니다. '종목·컨트랙트 등록'에서 종목을 먼저 만들어 주세요.",
    );
  }
  if (current.registrations.get(productNo)?.status !== "VERIFIED") {
    throw new ChainAdminError(
      "COMMON-007",
      "컨트랙트 등록이 확인되지 않았습니다. '종목·컨트랙트 등록'에서 Owner 배포 결과를 등록해 주세요.",
    );
  }
  const accounts = ledgerOf(row.issuance).map((entry) => entry.accountNo);
  const noWallet = accounts.filter(
    (accountNo) => current.wallets.get(accountNo)?.status !== "ACTIVE",
  );
  if (noWallet.length > 0) {
    throw new ChainAdminError(
      "IDENTITY-001",
      `지갑 주소가 매핑되지 않은 투자자가 ${noWallet.length}명 있습니다(예: ${noWallet[0]}). '투자자 검증·지갑·신원'에서 처리해 주세요.`,
    );
  }
  const noIdentity = accounts.filter(
    (accountNo) =>
      current.identities.get(`${productNo}:${accountNo}`)?.status !==
      "REGISTERED",
  );
  if (noIdentity.length > 0) {
    throw new ChainAdminError(
      "IDENTITY-002",
      `종목 신원이 등록되지 않은 투자자가 ${noIdentity.length}명 있습니다(예: ${noIdentity[0]}). '투자자 검증·지갑·신원'에서 등록해 주세요.`,
    );
  }
}

// ── 체인 작업 ──────────────────────────────────────────────

/** 다른 기능의 발행·소각 기록에서 체인 작업을 만들어 보여 준다. */
function derivedOperations(): ChainOperation[] {
  const operations: ChainOperation[] = [];
  for (const { issuance } of searchIssuances({ page: 1, size: 1000 }).items) {
    if (issuance.operationId && issuance.txHash && issuance.requestedAt) {
      const done = issuance.status === "ISSUED";
      operations.push({
        operationId: issuance.operationId,
        type: "ISSUANCE",
        productNo: issuance.productNo,
        phase: done ? "RECONCILE" : "ISSUE",
        status: done ? "COMPLETED" : "WAITING_FINALITY",
        startedAt: issuance.requestedAt,
        attempts: [
          {
            attemptId: "A1",
            nonce: nonceOf(issuance.operationId),
            signerAddress: OPERATOR_ADDRESS,
            status: done ? "FINALIZED" : "SUBMITTED",
            txHash: issuance.txHash,
            submittedAt: issuance.requestedAt,
            receiptStatus: done ? 1 : null,
            blockNumber: done ? issuance.blockNumber : undefined,
            blockHash: done
              ? mockHash(`block:${issuance.operationId}`, 64)
              : undefined,
          },
        ],
      });
    }
    const listing = listingByApplication(issuance.applicationId);
    const burn = listing ? closureOf(listing.code)?.burn : undefined;
    if (burn) {
      const closed = closureOf(listing?.code ?? "")?.status === "CLOSED";
      operations.push({
        operationId: burn.operationId,
        type: "REDEMPTION",
        productNo: issuance.productNo,
        phase: "RECONCILE",
        status: closed ? "COMPLETED" : "RECONCILING",
        startedAt: burn.requestedAt,
        attempts: [
          {
            attemptId: "A1",
            nonce: nonceOf(burn.operationId),
            signerAddress: OPERATOR_ADDRESS,
            status: "FINALIZED",
            txHash: burn.txHash,
            submittedAt: burn.requestedAt,
            receiptStatus: 1,
            blockNumber: burn.blockNumber,
            blockHash: mockHash(`block:${burn.operationId}`, 64),
          },
        ],
      });
    }
  }
  return operations;
}

export function listOperations(): ChainOperation[] {
  return [...state().operations, ...derivedOperations()].sort((a, b) =>
    b.startedAt.localeCompare(a.startedAt),
  );
}

export function getOperation(operationId: string): ChainOperation | null {
  return (
    listOperations().find((item) => item.operationId === operationId) ?? null
  );
}

/** BC-011: 거래 해시로 연결된 작업과 시도를 찾는다. */
export function findByTxHash(
  txHash: string,
): { operation: ChainOperation; attemptId: string } | null {
  const needle = txHash.trim().toLowerCase();
  if (needle === "") return null;
  for (const operation of listOperations()) {
    const attempt = operation.attempts.find(
      (item) => item.txHash.toLowerCase() === needle,
    );
    if (attempt) return { operation, attemptId: attempt.attemptId };
  }
  return null;
}

export function shortHash(value: string): string {
  return shorten(value);
}

export type { OperationType };
