import { problem } from "@/shared/lib/problem";
import { mtsProductDetail } from "@/features/offerings/store";

// MTS 상품 상세 조회. 공개 예약된 상품만 응답한다.
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  const detail = mtsProductDetail(id, new Date().toISOString());
  if (!detail) {
    return problem(
      404,
      "공개된 상품이 아닙니다.",
      `/api/v1/products/${id}`,
      "PRODUCT-404",
    );
  }
  return Response.json(detail);
}
