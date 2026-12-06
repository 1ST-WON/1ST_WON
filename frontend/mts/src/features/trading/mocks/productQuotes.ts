import {
  amountChange,
  changeRate,
  priceAfterMovement,
} from "@/shared/lib/money";
import { sampleIssues } from "./sampleIssues";

export const periods = ["1일", "1주", "1달", "3달", "1년"] as const;
export type Period = (typeof periods)[number];
export type PricePoint = { time: number; price: bigint };
const durations: Record<Period, number> = {
  "1일": 1,
  "1주": 7,
  "1달": 30,
  "3달": 90,
  "1년": 365,
};
const day = 86_400_000;
export const quoteInterval = 5000;
const precision = BigInt(1_000_000_000);
type SampleIssue = (typeof sampleIssues)[number];

function anchor(index: number, seed: bigint) {
  const multiplier = BigInt(0x45d9f3b);
  let hash = BigInt.asIntN(32, (BigInt(index) ^ seed) * multiplier);
  hash = BigInt.asIntN(
    32,
    (hash ^ (BigInt.asUintN(32, hash) >> BigInt(16))) * multiplier,
  );
  const normalized = BigInt.asUintN(
    32,
    hash ^ (BigInt.asUintN(32, hash) >> BigInt(16)),
  );
  return (normalized * precision) / BigInt(0xffff_ffff) - precision / BigInt(2);
}

function drift(time: number, span: number, seed: bigint) {
  const slot = Math.floor(time / span);
  const fraction = BigInt(time - slot * span);
  const start = anchor(slot, seed);
  return start + ((anchor(slot + 1, seed) - start) * fraction) / BigInt(span);
}

function priceAt(issue: SampleIssue, time: number) {
  const { base, tick, bias, amplitude } = issue;
  const movement =
    bias * precision +
    (amplitude *
      (BigInt(140) * drift(time, 40 * day, base) +
        BigInt(55) * drift(time, 3 * day, base) +
        BigInt(25) * drift(time, 10_800_000, base) +
        BigInt(7) * drift(time, 2_100_000, base) +
        BigInt(2) * drift(time, 65_000, base))) /
      BigInt(10);
  return priceAfterMovement(base, tick, movement, BigInt(1000) * precision);
}

function summary(issue: SampleIssue, asOf: number) {
  const { id, issuer, name, category } = issue;
  const price = priceAt(issue, asOf);
  const change = amountChange(price, issue.base);
  return {
    id,
    issuer,
    name,
    category,
    price,
    change,
    rate: changeRate(price, change) ?? BigInt(0),
    asOf,
  };
}

export type ProductQuote = ReturnType<typeof summary>;

export function mockQuotes(asOf: number) {
  return sampleIssues.map((issue) => summary(issue, asOf));
}

export function mockProduct(id: string, period: Period, asOf: number) {
  const issue = sampleIssues.find((entry) => entry.id === id);
  if (!issue) return undefined;

  const span = durations[period] * day;
  const start = asOf - span;
  const step = span / 48;
  const times = [start];
  for (
    let time = (Math.floor(start / step) + 1) * step;
    time < asOf;
    time += step
  ) {
    times.push(time);
  }
  times.push(asOf);

  return {
    ...summary(issue, asOf),
    fields: issue.fields,
    updates: issue.updates,
    basis: issue.basis,
    points: times.map((time) => ({ time, price: priceAt(issue, time) })),
  };
}

export type ProductDetail = NonNullable<ReturnType<typeof mockProduct>>;
