import {
  addAmount,
  addUnits,
  allocateUnits,
  amountChange,
  amountForUnits,
  minAmount,
} from "@/shared/lib/money";
import { details } from "./details";
import { sourceTerms } from "./sourceContent";

const day = 86_400_000;
const kstOffset = 9 * 3_600_000;
const statusOrder = { 진행중: 0, 예정: 1, 마감: 2 };

export type OfferingStatus = keyof typeof statusOrder;
export type OfferingId = keyof typeof details;

export type DemoApplication = {
  productId: OfferingId;
  quantity: string;
  at: number;
  settled: boolean;
};

export function listOfferings(now: number, applications: DemoApplication[]) {
  const today = Math.floor((now + kstOffset) / day) * day - kstOffset;
  return sourceTerms
    .map((term) => {
      const start = today + parseInt(term.opens, 10) * day;
      const end = today + (parseInt(term.closes, 10) + 1) * day - 1;
      const status: OfferingStatus =
        now < start ? "예정" : now <= end ? "진행중" : "마감";
      const application = applications.find(
        (item) => item.productId === term.id,
      );
      const totalUnits = BigInt(term.totalUnits);
      const subscribedUnits =
        status === "예정"
          ? BigInt(0)
          : minAmount(
              totalUnits,
              addUnits(
                BigInt(term.seedSubscribed),
                BigInt(application?.quantity ?? "0"),
              ),
            );
      return {
        id: term.id,
        issuer: term.issuer,
        name: term.name,
        category: term.category,
        months: term.months,
        unitLabel: term.unitLabel,
        status,
        start,
        end,
        daysLeft: Math.max(0, Math.ceil((end - now) / day)),
        unitPrice: BigInt(term.unitPrice),
        minUnits: BigInt(term.minUnits),
        maxUnits: BigInt(term.maxUnits),
        totalUnits,
        subscribedUnits,
        totalAmount: amountForUnits(totalUnits, BigInt(term.unitPrice)),
        closeDemand: BigInt(term.closeDemand),
        detail: details[term.id],
      };
    })
    .sort(
      (left, right) =>
        statusOrder[left.status] - statusOrder[right.status] ||
        left.end - right.end,
    );
}

export type Offering = ReturnType<typeof listOfferings>[number];

export function applicationAmounts(
  item: Offering,
  application: DemoApplication,
) {
  const quantity = BigInt(application.quantity);
  const total = amountForUnits(quantity, item.unitPrice);
  const allocated = allocateUnits(quantity, item.totalUnits, item.closeDemand);
  const paid = amountForUnits(allocated, item.unitPrice);
  return {
    quantity,
    total,
    allocated,
    paid,
    refund: amountChange(total, paid),
  };
}

export function offeringBalances(
  items: Offering[],
  applications: DemoApplication[],
) {
  return applications.reduce(
    (balances, application) => {
      const item = items.find((entry) => entry.id === application.productId);
      if (!item) return balances;
      const { total, paid } = applicationAmounts(item, application);
      return application.settled
        ? { ...balances, paid: addAmount(balances.paid, paid) }
        : { ...balances, reserved: addAmount(balances.reserved, total) };
    },
    { reserved: BigInt(0), paid: BigInt(0) },
  );
}

export function offeringLabel(status: OfferingStatus) {
  if (status === "진행중") return "청약 중";
  return status === "예정" ? "청약 예정" : "청약 마감";
}

const kstDay = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  month: "numeric",
  day: "2-digit",
});
const kstStamp = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Seoul",
  dateStyle: "short",
  timeStyle: "short",
});

export function offeringDay(time: number) {
  const parts = kstDay.formatToParts(time);
  return `${parts.find((part) => part.type === "month")?.value}.${parts.find((part) => part.type === "day")?.value}`;
}

export function offeringStamp(time: number) {
  return kstStamp.format(time).replaceAll("-", ".");
}
