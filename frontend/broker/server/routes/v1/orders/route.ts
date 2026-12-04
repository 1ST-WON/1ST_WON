import {
  handleOrderApi,
  readJson,
  text,
} from "@/features/order-management/api";
import { placeOrder } from "@/features/order-management/store";
import { problem } from "@/shared/lib/problem";

// MTS 주문 접수. Idempotency-Key 헤더로 중복 접수를 막는다.
// 주소와 필드는 MTS 연동 명세가 확정되기 전의 임시 형식이다. 투자자 인증은 MTS 연동 시 붙인다.
export async function POST(request: Request) {
  const instance = "/api/v1/orders";
  const idempotencyKey = request.headers.get("Idempotency-Key")?.trim() ?? "";
  if (!idempotencyKey)
    return problem(
      400,
      "Idempotency-Key 헤더가 필요합니다.",
      instance,
      "ORD-400",
    );

  const body = await readJson(request);
  const listingCode = text(body?.listingCode);
  const accountNo = text(body?.accountNo);
  const side = text(body?.side);
  const units = text(body?.units);
  const priceWon = text(body?.priceWon);
  if (!listingCode || !accountNo || !side || !units || !priceWon) {
    return problem(
      400,
      "listingCode, accountNo, side(BUY|SELL), units, priceWon(문자열)을 확인해 주세요.",
      instance,
      "ORD-400",
    );
  }

  return handleOrderApi(instance, () => {
    const { order, replayed } = placeOrder(
      { listingCode, accountNo, side, units, priceWon },
      new Date().toISOString(),
      idempotencyKey,
    );
    return Response.json(
      {
        id: order.id,
        listingCode: order.listingCode,
        side: order.side,
        units: order.units,
        priceWon: order.priceWon,
        orderedAt: order.orderedAt,
      },
      { status: replayed ? 200 : 201 },
    );
  });
}
