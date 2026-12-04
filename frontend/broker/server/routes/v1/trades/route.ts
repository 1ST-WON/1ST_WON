import {
  handleOrderApi,
  readJson,
  text,
} from "@/features/order-management/api";
import { receiveTrade } from "@/features/order-management/store";
import { problem } from "@/shared/lib/problem";

// 거래소 체결 수신(매수·매도 주문 한 쌍). 같은 tradeId는 한 번만 반영한다.
// 주소와 필드는 거래소 연동 명세가 확정되기 전의 임시 형식이다.
export async function POST(request: Request) {
  const instance = "/api/v1/trades";
  const body = await readJson(request);
  const tradeId = text(body?.tradeId);
  const buyOrderId = text(body?.buyOrderId);
  const sellOrderId = text(body?.sellOrderId);
  const units = text(body?.units);
  const priceWon = text(body?.priceWon);
  if (!tradeId || !buyOrderId || !sellOrderId || !units || !priceWon) {
    return problem(
      400,
      "tradeId, buyOrderId, sellOrderId, units, priceWon(문자열)을 확인해 주세요.",
      instance,
      "ORD-400",
    );
  }
  return handleOrderApi(instance, () => {
    const { replayed } = receiveTrade(
      { tradeId, buyOrderId, sellOrderId, units, priceWon },
      new Date().toISOString(),
    );
    return Response.json(
      { tradeId, buyOrderId, sellOrderId, units, priceWon },
      { status: replayed ? 200 : 201 },
    );
  });
}
