import {
  amountForUnits,
  formatUnits,
  formatWon,
  percentOfWon,
} from "@/shared/lib/money";
import { appendHistory } from "@/features/applications/store";
import {
  getOffering,
  listOfferings,
  publicationPhase,
  type Offering,
} from "@/features/offerings/store";
import { checkSubscription } from "@/features/products/store";
import { scaledShares } from "@/features/products/rules";
import {
  competitionRate,
  planAllocation,
  type AllocationRequest,
} from "./allocation";
import {
  ALLOCATION_OUTCOME_LABELS,
  type InvestorAllocation,
  type SubscribeInput,
  type SubscribeResult,
  type Subscription,
  type SubscriptionBook,
} from "./types";

export class SubscriptionRuleError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

/** 청약증거금 비율(%). 시연 기준 100%이며 설정값으로 확장할 수 있다. */
export const DEPOSIT_RATE_PERCENT = 100;

export function depositFor(units: string, unitPriceWon: string): string {
  return percentOfWon(
    amountForUnits(units, unitPriceWon),
    DEPOSIT_RATE_PERCENT,
  );
}

// ── 예시 데이터 ─────────────────────────────────────────────

const SURNAMES = [
  "김",
  "이",
  "박",
  "최",
  "정",
  "강",
  "조",
  "윤",
  "장",
  "임",
  "한",
  "오",
  "서",
  "신",
  "권",
];
const GIVEN = [
  "민",
  "서",
  "지",
  "현",
  "준",
  "우",
  "예",
  "도",
  "하",
  "수",
  "윤",
  "진",
  "은",
  "태",
  "연",
];

/** 재현 가능한 의사 난수(LCG). 예시 데이터가 서버를 켤 때마다 같도록 한다. */
function seededRandom(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state / 2147483648;
  };
}

function seedSubscriptions(
  offering: Offering,
  count: number,
  unitsRange: [number, number],
  window: { from: number; to: number },
  seed: number,
): Subscription[] {
  const terms = offering.product.settings.terms;
  if (!terms) return [];
  const random = seededRandom(seed);
  const step = (window.to - window.from) / count;
  return Array.from({ length: count }, (_, index) => {
    const units = String(
      unitsRange[0] +
        Math.floor(random() * (unitsRange[1] - unitsRange[0] + 1)),
    );
    const name = `${SURNAMES[Math.floor(random() * SURNAMES.length)]}*${GIVEN[Math.floor(random() * GIVEN.length)]}`;
    const investorId = `INV-${String(seed % 97).padStart(2, "0")}${String(index + 1).padStart(4, "0")}`;
    return {
      id: `SUB-${offering.product.application.id.slice(-4)}-${String(index + 1).padStart(5, "0")}`,
      investorId,
      investorName: name,
      units,
      depositWon: depositFor(units, terms.unitPriceWon),
      subscribedAt: new Date(
        window.from + step * index + random() * step * 0.8,
      ).toISOString(),
      idempotencyKey: `seed-${investorId}`,
    };
  });
}

/** 모집 좌수와 정확히 같은 청약(20명 × 500좌 = 10,000좌)이 모인 시연 건 */
export const SEED_EXACT_APPLICATION = "APP-2611-0020";

function seedBooks(): Map<string, SubscriptionBook> {
  const books = new Map<string, SubscriptionBook>();
  const now = Date.now();
  for (const offering of listOfferings()) {
    const publication = offering.record.publication;
    if (!publication) continue;
    const id = offering.product.application.id;
    const from = new Date(publication.openAt).getTime();
    const to = Math.min(new Date(publication.closeAt).getTime(), now) - 60_000;
    // APP-2611-0001: 10,000좌 모집에 약 1.4배 초과 청약 / APP-2611-0003: 진행 중(일부만 청약)
    // 청약 개시 전인 상품(공개 예약)은 아직 받은 청약이 없다.
    const subscriptions =
      to <= from
        ? []
        : id === "APP-2611-0001"
          ? seedSubscriptions(offering, 90, [60, 250], { from, to }, 11)
          : id === SEED_EXACT_APPLICATION
            ? seedSubscriptions(offering, 20, [500, 500], { from, to }, 37)
            : seedSubscriptions(offering, 24, [200, 2_500], { from, to }, 23);
    books.set(id, { applicationId: id, subscriptions });
  }
  return books;
}

const globalStore = globalThis as typeof globalThis & {
  __subscriptionStoreV5?: Map<string, SubscriptionBook>;
};

/** 시연 데이터 기준 시각: 청약 마감 일시로부터 몇 시간 뒤. 마감→배정→확정→환불 순으로 이어 간다. */
export const SEED_SETTLED_APPLICATION = "APP-2611-0001";
/** 마감·배정·전자등록·발행·거래 개시까지 시드로 끝내 두는 상품 */
export const SEED_SETTLED_APPLICATIONS = [SEED_SETTLED_APPLICATION];
export function seedSettledAt(closeAt: string, hours: number): string {
  return new Date(Date.parse(closeAt) + hours * 3_600_000).toISOString();
}

/**
 * 시연 데이터: 하늘진바이오(APP-2611-0001)는 마감·배정 확정·환불 처리까지 끝난 상태로 시작한다.
 * 실제 처리 규칙(마감 → 배정 → 확정 → 환불)을 그대로 거쳐 만든다.
 */
function seedSettledChain() {
  for (const applicationId of SEED_SETTLED_APPLICATIONS)
    seedSettledOne(applicationId);
}

function seedSettledOne(applicationId: string) {
  const listing = getListing(applicationId);
  const publication = listing?.offering.record.publication;
  if (!listing || !publication) return;
  const actor = "김우리";
  const closeAt = publication.closeAt;
  confirmClosing(applicationId, actor, seedSettledAt(closeAt, 1));
  runAllocation(applicationId, actor);
  confirmAllocation(applicationId, actor);
  const refundPending = listing.book.allocation?.rows.some(
    (row) => row.refundStatus === "PENDING",
  );
  if (refundPending) processRefunds(applicationId, actor);
  const { book } = listing;
  if (book.closing) book.closing.closedAt = seedSettledAt(closeAt, 1);
  if (book.allocation) {
    book.allocation.computedAt = seedSettledAt(closeAt, 3);
    book.allocation.confirmedAt = seedSettledAt(closeAt, 5);
    for (const row of book.allocation.rows)
      if (row.refundedAt) row.refundedAt = seedSettledAt(closeAt, 6);
  }
}

function store(): Map<string, SubscriptionBook> {
  if (!globalStore.__subscriptionStoreV5) {
    globalStore.__subscriptionStoreV5 = seedBooks();
    seedSettledChain();
  }
  return globalStore.__subscriptionStoreV5;
}

// ── 조회 ───────────────────────────────────────────────────

export interface Listing {
  offering: Offering;
  book: SubscriptionBook;
}

/** 공개 예약된 상품만 청약 대상이다. */
export function getListing(applicationId: string): Listing | undefined {
  const offering = getOffering(applicationId);
  if (!offering?.record.publication) return undefined;
  const map = store();
  let book = map.get(applicationId);
  if (!book) {
    book = { applicationId, subscriptions: [] };
    map.set(applicationId, book);
  }
  return { offering, book };
}

export function listListings(): Listing[] {
  return listOfferings()
    .map((offering) => getListing(offering.product.application.id))
    .filter((listing): listing is Listing => Boolean(listing));
}

/** 투자자별 합계. 접수 시각은 투자자의 첫 청약 시각이다. */
export function aggregateByInvestor(subscriptions: Subscription[]) {
  const byInvestor = new Map<
    string,
    { investorName: string; units: bigint; deposit: bigint; first: string }
  >();
  for (const subscription of subscriptions) {
    const current = byInvestor.get(subscription.investorId);
    byInvestor.set(subscription.investorId, {
      investorName: subscription.investorName,
      units: (current?.units ?? BigInt(0)) + BigInt(subscription.units),
      deposit:
        (current?.deposit ?? BigInt(0)) + BigInt(subscription.depositWon),
      first:
        current && current.first < subscription.subscribedAt
          ? current.first
          : subscription.subscribedAt,
    });
  }
  return byInvestor;
}

/** SEC-018 청약 현황 집계 */
export function subscriptionStats(listing: Listing) {
  const terms = listing.offering.product.settings.terms;
  const { subscriptions } = listing.book;
  const totalUnits = subscriptions
    .reduce((sum, item) => sum + BigInt(item.units), BigInt(0))
    .toString();
  const totalDepositWon = subscriptions
    .reduce((sum, item) => sum + BigInt(item.depositWon), BigInt(0))
    .toString();
  return {
    totalUnits,
    totalDepositWon,
    investorCount: aggregateByInvestor(subscriptions).size,
    subscriptionCount: subscriptions.length,
    competitionRate: terms ? competitionRate(totalUnits, terms.units) : "0.00",
    units: terms?.units ?? "0",
    minUnits: terms?.minUnits ?? "0",
  };
}

function mustGet(
  applicationId: string,
): Listing & { terms: NonNullable<Offering["product"]["settings"]["terms"]> } {
  const listing = getListing(applicationId);
  const terms = listing?.offering.product.settings.terms;
  if (!listing || !terms)
    throw new SubscriptionRuleError("SUB-404", "공개된 상품이 아닙니다.");
  return { ...listing, terms };
}

// ── 청약 접수 (MTS) ─────────────────────────────────────────

const UNITS_PATTERN = /^[1-9][0-9]{0,17}$/;

/**
 * 청약 접수. MTS 청약 API와 포털의 모의 청약이 함께 쓴다.
 * 같은 Idempotency-Key로 다시 오면 새로 접수하지 않고 처음 결과를 돌려준다.
 */
export function subscribe(
  applicationId: string,
  input: SubscribeInput,
  nowIso = new Date().toISOString(),
): SubscribeResult {
  const listing = getListing(applicationId);
  const terms = listing?.offering.product.settings.terms;
  if (!listing || !terms)
    return {
      ok: false,
      status: 404,
      code: "SUB-404",
      message: "공개된 상품이 아닙니다.",
    };
  if (!input.idempotencyKey) {
    return {
      ok: false,
      status: 400,
      code: "SUB-400",
      message: "Idempotency-Key가 필요합니다.",
    };
  }

  const previous = listing.book.subscriptions.find(
    (item) => item.idempotencyKey === input.idempotencyKey,
  );
  if (previous) {
    const same =
      previous.investorId === input.investorId &&
      previous.units === input.units;
    return same
      ? { ok: true, replayed: true, subscription: previous }
      : {
          ok: false,
          status: 409,
          code: "SUB-409",
          message: "같은 요청 키로 다른 내용의 청약이 들어왔습니다.",
        };
  }

  const phase = publicationPhase(listing.offering.record, nowIso);
  if (phase !== "OPEN") {
    return {
      ok: false,
      status: 409,
      code: "SUB-410",
      message:
        phase === "SCHEDULED"
          ? "청약 개시 전입니다."
          : "청약이 마감되었습니다.",
    };
  }
  const prospectus = listing.offering.record.prospectus;
  const confirmed = listing.book.prospectusConfirmations?.[input.investorId];
  if (!prospectus || confirmed?.version !== prospectus.version) {
    return {
      ok: false,
      status: 409,
      code: "SUB-412",
      message: confirmed
        ? `투자설명서가 v${prospectus?.version ?? "-"}로 바뀌었습니다. 다시 확인한 뒤 청약해 주세요.`
        : "투자설명서를 확인한 뒤 청약할 수 있습니다.",
    };
  }
  if (!UNITS_PATTERN.test(input.units)) {
    return {
      ok: false,
      status: 400,
      code: "SUB-003",
      message: "청약 좌수는 1좌 이상의 정수여야 합니다.",
    };
  }
  if (
    !/^[A-Z0-9-]{3,30}$/.test(input.investorId) ||
    input.investorName.trim() === ""
  ) {
    return {
      ok: false,
      status: 400,
      code: "SUB-400",
      message: "투자자 정보가 올바르지 않습니다.",
    };
  }

  const already =
    aggregateByInvestor(listing.book.subscriptions).get(input.investorId)
      ?.units ?? BigInt(0);
  const check = checkSubscription(applicationId, {
    investorType: input.investorType,
    alreadySubscribedUnits: already.toString(),
    requestedUnits: input.units,
  });
  if (!check.allowed)
    return { ok: false, status: 400, code: check.code, message: check.reason };

  const subscription: Subscription = {
    id: `SUB-${applicationId.slice(-4)}-${String(listing.book.subscriptions.length + 1).padStart(5, "0")}`,
    investorId: input.investorId,
    investorName: input.investorName.trim(),
    units: input.units,
    depositWon: depositFor(input.units, terms.unitPriceWon),
    subscribedAt: nowIso,
    idempotencyKey: input.idempotencyKey,
  };
  listing.book.subscriptions.push(subscription);
  return { ok: true, replayed: false, subscription };
}

/**
 * 투자자의 투자설명서 확인. 현재 버전만 확인할 수 있고, 설명서가 다시 등록되면 새로 확인해야 한다.
 * 청약 기간 중에만 받는다.
 */
export function confirmProspectus(
  applicationId: string,
  input: { investorId: string; version: number },
  nowIso = new Date().toISOString(),
):
  | { ok: true; replayed: boolean }
  | { ok: false; status: number; code: string; message: string } {
  const listing = getListing(applicationId);
  const prospectus = listing?.offering.record.prospectus;
  if (!listing || !prospectus)
    return {
      ok: false,
      status: 404,
      code: "SUB-404",
      message: "공개된 상품이 아닙니다.",
    };
  if (!/^[A-Z0-9-]{3,30}$/.test(input.investorId))
    return {
      ok: false,
      status: 400,
      code: "SUB-400",
      message: "투자자 정보가 올바르지 않습니다.",
    };
  if (publicationPhase(listing.offering.record, nowIso) !== "OPEN")
    return {
      ok: false,
      status: 409,
      code: "SUB-410",
      message: "청약 기간이 아닙니다.",
    };
  if (input.version !== prospectus.version)
    return {
      ok: false,
      status: 409,
      code: "SUB-413",
      message: `현재 투자설명서는 v${prospectus.version}입니다. 요청 버전: v${input.version}`,
    };
  const book = listing.book;
  book.prospectusConfirmations ??= {};
  if (
    book.prospectusConfirmations[input.investorId]?.version ===
    prospectus.version
  )
    return { ok: true, replayed: true };
  book.prospectusConfirmations[input.investorId] = {
    version: prospectus.version,
    at: nowIso,
  };
  return { ok: true, replayed: false };
}

// ── SEC-019 마감 ────────────────────────────────────────────

export function confirmClosing(
  applicationId: string,
  actor: string,
  nowIso = new Date().toISOString(),
) {
  const listing = mustGet(applicationId);
  if (listing.book.closing)
    throw new SubscriptionRuleError("SUB-409", "이미 마감 처리되었습니다.");
  if (publicationPhase(listing.offering.record, nowIso) !== "CLOSED") {
    throw new SubscriptionRuleError(
      "SUB-411",
      "청약 마감 일시가 지나야 마감 처리할 수 있습니다.",
    );
  }
  const stats = subscriptionStats(listing);
  listing.book.closing = {
    totalUnits: stats.totalUnits,
    totalDepositWon: stats.totalDepositWon,
    investorCount: stats.investorCount,
    subscriptionCount: stats.subscriptionCount,
    closedBy: actor,
    closedAt: nowIso,
  };
  appendHistory(
    applicationId,
    actor,
    "청약 마감 처리",
    `${stats.investorCount}명 · ${formatUnits(stats.totalUnits)} · 경쟁률 ${stats.competitionRate}:1`,
  );
}

// ── SEC-020·023 배정 / SEC-021 확정 ─────────────────────────

export function runAllocation(applicationId: string, actor: string) {
  const { book, offering, terms } = mustGet(applicationId);
  if (!book.closing)
    throw new SubscriptionRuleError(
      "SUB-420",
      "청약 마감 처리 후 배정할 수 있습니다.",
    );
  if (book.allocation?.confirmedAt)
    throw new SubscriptionRuleError(
      "SUB-421",
      "확정된 배정은 다시 계산할 수 없습니다.",
    );

  const byInvestor = aggregateByInvestor(book.subscriptions);
  const requests: AllocationRequest[] = [...byInvestor.entries()].map(
    ([investorId, value]) => ({
      investorId,
      requestedUnits: value.units.toString(),
      firstSubscribedAt: value.first,
    }),
  );
  const plan = planAllocation(requests, terms.units, terms.minUnits);

  const rows: InvestorAllocation[] = requests
    .map((request) => {
      const value = byInvestor.get(request.investorId);
      const allocatedUnits = plan.allocations.get(request.investorId) ?? "0";
      const depositWon = (value?.deposit ?? BigInt(0)).toString();
      const paymentWon = amountForUnits(allocatedUnits, terms.unitPriceWon);
      return {
        investorId: request.investorId,
        investorName: value?.investorName ?? "",
        firstSubscribedAt: request.firstSubscribedAt,
        requestedUnits: request.requestedUnits,
        allocatedUnits,
        depositWon,
        paymentWon,
        refundWon: (BigInt(depositWon) - BigInt(paymentWon)).toString(),
        refundStatus: "NONE" as const,
      };
    })
    .sort((a, b) => (a.firstSubscribedAt < b.firstSubscribedAt ? -1 : 1));

  const structure = offering.product.settings.structure;
  const shares =
    structure && plan.outcome !== "FAILED"
      ? scaledShares(structure.investorShareBp, plan.issuedUnits, terms.units)
      : { investorShareBp: "0", companyShareBp: "10000" };

  book.allocation = {
    outcome: plan.outcome,
    requestedUnits: plan.requestedUnits,
    issuedUnits: plan.issuedUnits,
    lapsedUnits: (BigInt(terms.units) - BigInt(plan.issuedUnits)).toString(),
    investorShareBp: shares.investorShareBp,
    companyShareBp: shares.companyShareBp,
    rows,
    computedBy: actor,
    computedAt: new Date().toISOString(),
  };
  appendHistory(
    applicationId,
    actor,
    "배정 실행",
    ALLOCATION_OUTCOME_LABELS[plan.outcome],
  );
}

export function confirmAllocation(applicationId: string, actor: string) {
  const { book } = mustGet(applicationId);
  const allocation = book.allocation;
  if (!allocation)
    throw new SubscriptionRuleError("SUB-422", "배정을 먼저 실행해 주세요.");
  if (allocation.confirmedAt)
    throw new SubscriptionRuleError("SUB-421", "이미 확정된 배정입니다.");

  const allocatedTotal = allocation.rows.reduce(
    (sum, row) => sum + BigInt(row.allocatedUnits),
    BigInt(0),
  );
  if (allocatedTotal !== BigInt(allocation.issuedUnits)) {
    throw new SubscriptionRuleError(
      "SUB-423",
      "배정 합계가 발행 좌수와 맞지 않습니다. 배정을 다시 실행해 주세요.",
    );
  }

  for (const row of allocation.rows)
    row.refundStatus = BigInt(row.refundWon) > BigInt(0) ? "PENDING" : "NONE";
  allocation.confirmedBy = actor;
  allocation.confirmedAt = new Date().toISOString();
  appendHistory(
    applicationId,
    actor,
    "배정 결과 확정",
    allocation.outcome === "FAILED"
      ? "모집 취소 · 증거금 전액 환불 대상"
      : `${formatUnits(allocation.issuedUnits)} 발행 · 증거금에서 납입 차감`,
  );
}

// ── SEC-022 증거금 환불 ─────────────────────────────────────

export function processRefunds(applicationId: string, actor: string): number {
  const { book } = mustGet(applicationId);
  const allocation = book.allocation;
  if (!allocation?.confirmedAt)
    throw new SubscriptionRuleError(
      "SUB-430",
      "배정 확정 후 환불할 수 있습니다.",
    );
  const pending = allocation.rows.filter(
    (row) => row.refundStatus === "PENDING",
  );
  if (pending.length === 0)
    throw new SubscriptionRuleError("SUB-431", "환불할 대상이 없습니다.");

  const now = new Date().toISOString();
  let total = BigInt(0);
  for (const row of pending) {
    row.refundStatus = "COMPLETED";
    row.refundedAt = now;
    total += BigInt(row.refundWon);
  }
  appendHistory(
    applicationId,
    actor,
    "증거금 환불 처리",
    `${pending.length}명 · ${formatWon(total.toString())}`,
  );
  return pending.length;
}

// ── MTS 투자자 조회 ─────────────────────────────────────────

/** 투자자 본인의 청약·배정 결과. 배정은 확정된 뒤에만 보여 준다. */
export function investorSubscriptionView(
  applicationId: string,
  investorId: string,
) {
  const listing = getListing(applicationId);
  if (!listing) return undefined;
  const subscriptions = listing.book.subscriptions.filter(
    (item) => item.investorId === investorId,
  );
  if (subscriptions.length === 0) return undefined;
  const allocation = listing.book.allocation;
  const row = allocation?.confirmedAt
    ? allocation.rows.find((item) => item.investorId === investorId)
    : undefined;
  return {
    productId: applicationId,
    investorId,
    subscriptions: subscriptions.map(
      ({ id, units, depositWon, subscribedAt }) => ({
        id,
        units,
        depositWon,
        subscribedAt,
      }),
    ),
    allocation: row
      ? {
          outcome: allocation?.outcome,
          allocatedUnits: row.allocatedUnits,
          paymentWon: row.paymentWon,
          refundWon: row.refundWon,
          refundStatus: row.refundStatus,
          confirmedAt: allocation?.confirmedAt,
        }
      : null,
  };
}
