const integerFormat = new Intl.NumberFormat("ko-KR");

export function formatWon(amount: bigint) {
  return `${integerFormat.format(amount)}원`;
}

export function formatInteger(amount: bigint) {
  return integerFormat.format(amount);
}

export function formatBasisPoints(basisPoints: bigint) {
  const whole = basisPoints / BigInt(100);
  const fractional = String(basisPoints % BigInt(100)).padStart(2, "0");
  return `${formatInteger(whole)}.${fractional}%`;
}

export function formatCompactWon(amount: bigint, eokDigits = 1) {
  const wonPerEok = BigInt(100_000_000);
  const inEok = amount >= wonPerEok;
  const digits = inEok ? eokDigits : 3;
  const unit = inEok ? wonPerEok : BigInt(10_000);
  const scale = BigInt(10) ** BigInt(digits);
  const scaled = (amount * scale) / unit;
  const whole = formatInteger(scaled / scale);
  const fraction = String(scaled % scale)
    .padStart(digits, "0")
    .replace(/0+$/, "");
  return `${whole}${fraction ? `.${fraction}` : ""}${inEok ? "억 원" : "만 원"}`;
}

function formatTenths(value: bigint, fixed = false) {
  const absolute = value < BigInt(0) ? -value : value;
  const fraction = absolute % BigInt(10);
  return `${value < BigInt(0) ? "-" : ""}${formatInteger(absolute / BigInt(10))}${fixed || fraction ? `.${fraction}` : ""}`;
}

export function percentageText(part: bigint, total: bigint, fixed = false) {
  return formatTenths(
    total === BigInt(0) ? BigInt(0) : (part * BigInt(1000)) / total,
    fixed,
  );
}

export function scaleUnits(quantity: bigint, percent: bigint) {
  return (quantity * percent) / BigInt(100);
}

export function minAmount(left: bigint, right: bigint) {
  return left < right ? left : right;
}

export function simulateOffering(
  model: {
    tokenPrice: bigint;
    totalTokens: bigint;
    breakEvenSets: bigint;
    recoverySets: bigint;
    investorSharePercent: bigint;
  },
  investment: bigint,
  sets: bigint,
) {
  const {
    tokenPrice,
    totalTokens,
    breakEvenSets,
    recoverySets,
    investorSharePercent,
  } = model;
  const tokens = minAmount(totalTokens, investment / tokenPrice);
  const principal = amountForUnits(tokens, tokenPrice);
  const raise = amountForUnits(totalTokens, tokenPrice);
  const spread = recoverySets - breakEvenSets;
  const excess = sets > breakEvenSets ? sets - breakEvenSets : BigInt(0);
  const perSetNumerator = raise * BigInt(100);
  const perSetDenominator = investorSharePercent * spread;
  const payout = (excess * principal) / spread;
  return {
    tokens,
    principal,
    payout,
    perSet: perSetNumerator / perSetDenominator,
    profit: (excess * perSetNumerator) / perSetDenominator,
    pool: (excess * raise) / spread,
    gain: payout - principal,
    rate: percentageText(payout - principal, principal),
  };
}

export function allocateUnits(quantity: bigint, total: bigint, demand: bigint) {
  return demand <= total ? quantity : (quantity * total) / demand;
}

export function formatChangeRate(rate: bigint) {
  const absolute = rate < BigInt(0) ? -rate : rate;
  const sign = rate < BigInt(0) ? "-" : rate > BigInt(0) ? "+" : "";
  return `${sign}${absolute / BigInt(100)}.${String(absolute % BigInt(100)).padStart(2, "0")}%`;
}

export function changeRate(price: bigint, change: bigint) {
  const reference = price - change;
  return reference === BigInt(0) ? null : (change * BigInt(10_000)) / reference;
}

export function compareAmount(left: bigint, right: bigint) {
  return left < right ? -1 : left > right ? 1 : 0;
}

export function rangePosition(price: bigint, high: bigint, low: bigint) {
  if (high === low) return "74";
  const coordinate =
    BigInt(12_700) - (BigInt(10_100) * (price - low)) / (high - low);
  return `${coordinate / BigInt(100)}.${String(coordinate % BigInt(100)).padStart(2, "0")}`;
}

export function percentage(part: bigint, total: bigint) {
  return (part * BigInt(100)) / total;
}

export function amountForUnits(quantity: bigint, unitPrice: bigint) {
  return quantity * unitPrice;
}

export function orderAmounts(quantity: bigint, unitPrice: bigint) {
  const total = amountForUnits(quantity, unitPrice);
  const fee = (total * BigInt(20)) / BigInt(10_000);
  return { total, fee, requiredCash: total + fee, proceeds: total - fee };
}

export function addAmount(left: bigint, right: bigint) {
  return left + right;
}

export function averageUnitPrice(cost: bigint, quantity: bigint) {
  return cost / quantity;
}

export function demoDistributionAmount(cost: bigint, quantity: bigint) {
  const perUnit = (cost * BigInt(3)) / (quantity * BigInt(100));
  return amountForUnits(quantity, perUnit);
}

export function remainingPositionCost(
  cost: bigint,
  previous: bigint,
  remaining: bigint,
) {
  return (cost * remaining) / previous;
}

export function absoluteAmount(amount: bigint) {
  return amount < BigInt(0) ? -amount : amount;
}

export function formatUsdCents(amount: bigint) {
  const cents = absoluteAmount(amount);
  const dollars = new Intl.NumberFormat("en-US").format(cents / BigInt(100));
  return `${amount < BigInt(0) ? "-" : ""}$${dollars}.${String(cents % BigInt(100)).padStart(2, "0")}`;
}

export function wonFromUsdCents(amount: bigint, wonPerDollar: bigint) {
  return (amount * wonPerDollar) / BigInt(100);
}

export function dayValueChange(value: bigint, changeBps: bigint) {
  return (value * changeBps) / (BigInt(10_000) + changeBps);
}

export function priceAfterMovement(
  base: bigint,
  tick: bigint,
  movement: bigint,
  scale: bigint,
) {
  return base + tick * ((base * movement) / (scale * tick));
}

export function amountChange(amount: bigint, reference: bigint) {
  return amount - reference;
}

export function addUnits(quantity: bigint, increment: bigint) {
  return quantity + increment;
}

export function compareProportion(
  left: readonly [bigint, bigint],
  right: readonly [bigint, bigint],
) {
  return compareAmount(left[0] * right[1], right[0] * left[1]);
}
