import { z } from "zod";
import { addAmount, demoDistributionAmount } from "@/shared/lib/money";
import type { DemoPosition } from "./orderDemo";

const dateFormat = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function payoutDay(time: number) {
  const parts = dateFormat.formatToParts(time);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((entry) => entry.type === type)?.value;
  return `${part("year")}.${part("month")}.${part("day")}`;
}

const distributionSchema = z.object({
  id: z.string().uuid(),
  securityId: z.string(),
  recordAt: z.number().finite(),
  eligibleQuantity: z.string().regex(/^[1-9]\d*$/),
  payableAmount: z.string().regex(/^\d+$/),
  status: z.enum(["PENDING", "PAID", "ZERO_AMOUNT", "FAILED"]),
});

const extinguishmentSchema = z.object({
  securityId: z.string(),
  quantity: z.string().regex(/^[1-9]\d*$/),
  at: z.number().finite(),
});

const storageSchema = z.object({
  distributions: distributionSchema.array(),
  extinguishments: extinguishmentSchema.array(),
});

export type DemoPayouts = z.infer<typeof storageSchema>;
export type PayoutAction = "distribute" | "pay" | "extinguish";
type PayoutResult = { next: DemoPayouts } | { error: string };

const storageKey = "mts.demo.payouts";
export const emptyPayouts: DemoPayouts = {
  distributions: [],
  extinguishments: [],
};

export function readDemoPayouts(): DemoPayouts {
  const stored = sessionStorage.getItem(storageKey);
  if (!stored) return emptyPayouts;
  try {
    const result = storageSchema.safeParse(JSON.parse(stored));
    return result.success ? result.data : emptyPayouts;
  } catch (error) {
    if (error instanceof SyntaxError) return emptyPayouts;
    throw error;
  }
}

export function writeDemoPayouts(payouts: DemoPayouts) {
  sessionStorage.setItem(storageKey, JSON.stringify(payouts));
}

export function paidDistributions(payouts: DemoPayouts) {
  return payouts.distributions.reduce(
    (total, row) =>
      row.status === "PAID"
        ? addAmount(total, BigInt(row.payableAmount))
        : total,
    BigInt(0),
  );
}

export function advancePayouts(
  current: DemoPayouts,
  action: PayoutAction,
  holdings: ReadonlyMap<string, DemoPosition>,
  now: number,
): PayoutResult {
  if (action === "pay") {
    if (!current.distributions.some((row) => row.status === "PENDING")) {
      return { error: "지급할 분배가 없어요." };
    }
    return {
      next: {
        ...current,
        distributions: current.distributions.map((row) =>
          row.status === "PENDING" ? { ...row, status: "PAID" } : row,
        ),
      },
    };
  }

  if (action === "extinguish") {
    if (!holdings.size) return { error: "소각할 보유 토큰이 없어요." };
    if (
      current.distributions.some(
        (row) => row.status === "PENDING" || row.status === "FAILED",
      )
    ) {
      return {
        error:
          "지급이 끝나지 않은 분배가 있어 소각할 수 없어요. 먼저 분배를 지급해 주세요.",
      };
    }
    const extinguishments = Array.from(holdings, ([securityId, position]) => ({
      securityId,
      quantity: String(position.quantity),
      at: now,
    }));
    return {
      next: {
        ...current,
        extinguishments: [...extinguishments, ...current.extinguishments],
      },
    };
  }

  if (!holdings.size) return { error: "분배를 받을 보유 토큰이 없어요." };

  const recordDay = payoutDay(now);
  const recorded = new Set(
    current.distributions
      .filter((row) => payoutDay(row.recordAt) === recordDay)
      .map((row) => row.securityId),
  );
  const distributions: DemoPayouts["distributions"] = [];

  for (const [securityId, position] of holdings) {
    if (recorded.has(securityId)) continue;
    const payable = demoDistributionAmount(position.cost, position.quantity);
    distributions.push({
      id: crypto.randomUUID(),
      securityId,
      recordAt: now,
      eligibleQuantity: String(position.quantity),
      payableAmount: String(payable),
      status: payable > BigInt(0) ? "PENDING" : "ZERO_AMOUNT",
    });
  }

  if (!distributions.length)
    return { error: "오늘 기준으로 이미 분배를 산정했어요." };
  return {
    next: {
      ...current,
      distributions: [...distributions, ...current.distributions],
    },
  };
}
