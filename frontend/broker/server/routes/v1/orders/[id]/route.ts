import {
  handleOrderApi,
  readJson,
  text,
} from "@/features/order-management/api";
import { amendOrder, cancelOrder } from "@/features/order-management/store";
import { problem } from "@/shared/lib/problem";

// MTS 주문 정정·취소. 주소와 필드는 MTS 연동 명세가 확정되기 전의 임시 형식이다.
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  const instance = `/api/v1/orders/${id}`;
  const body = await readJson(request);
  const units = text(body?.units);
  const priceWon = text(body?.priceWon);
  if (!units || !priceWon)
    return problem(
      400,
      "units, priceWon(문자열)을 확인해 주세요.",
      instance,
      "ORD-400",
    );
  return handleOrderApi(instance, () => {
    amendOrder(id, { units, priceWon }, new Date().toISOString());
    return Response.json({ id, units, priceWon });
  });
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  return handleOrderApi(`/api/v1/orders/${id}`, () => {
    cancelOrder(id, new Date().toISOString());
    return Response.json({ id, cancelled: true });
  });
}
