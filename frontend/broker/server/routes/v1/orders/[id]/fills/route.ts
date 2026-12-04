import {
  handleOrderApi,
  readJson,
  text,
} from "@/features/order-management/api";
import { receiveFill } from "@/features/order-management/store";
import { problem } from "@/shared/lib/problem";

// 거래소 체결 수신. 같은 fillId는 한 번만 반영한다.
// 주소와 필드는 거래소 연동 명세가 확정되기 전의 임시 형식이다.
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  const instance = `/api/v1/orders/${id}/fills`;
  const body = await readJson(request);
  const fillId = text(body?.fillId);
  const units = text(body?.units);
  const priceWon = text(body?.priceWon);
  if (!fillId || !units || !priceWon)
    return problem(
      400,
      "fillId, units, priceWon(문자열)을 확인해 주세요.",
      instance,
      "ORD-400",
    );
  return handleOrderApi(instance, () => {
    const { replayed } = receiveFill(
      id,
      { fillId, units, priceWon },
      new Date().toISOString(),
    );
    return Response.json(
      { orderId: id, fillId, units, priceWon },
      { status: replayed ? 200 : 201 },
    );
  });
}
