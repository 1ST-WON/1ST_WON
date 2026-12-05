import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { brokerApi } from "@/shared/api/browser-auth";
import { requireData } from "@/shared/api/require-data";
import { PageHeader } from "@/shared/ui/PageHeader";

const pageSize = 20;
const labels = {
  RECEIVED: "주문 접수",
  ROUTING: "전달 중",
  OPEN: "접수 완료",
  PARTIALLY_FILLED: "부분 체결",
  FILLED: "체결 완료",
  CANCEL_PENDING: "취소 진행",
  CANCELLED: "취소 완료",
  REJECTED: "주문 거절",
};

function isStatus(value: string): value is keyof typeof labels {
  return Object.hasOwn(labels, value);
}

export function LiveOrderWorkspace() {
  const [params, setParams] = useSearchParams();
  const suppliedPage = Number(params.get("page"));
  const page =
    Number.isSafeInteger(suppliedPage) && suppliedPage > 0
      ? suppliedPage - 1
      : 0;
  const id = params.get("id") ?? "";
  const rawStatus = params.get("status") ?? "";
  const status = isStatus(rawStatus) ? rawStatus : undefined;
  const orders = useQuery({
    queryKey: ["staff-orders", page, status],
    queryFn: async ({ signal }) =>
      requireData(
        await brokerApi.GET("/api/v1/orders", {
          signal,
          params: { query: { page, size: pageSize, status } },
        }),
      ),
  });
  const detail = useQuery({
    queryKey: ["staff-order", id],
    enabled: Boolean(id),
    queryFn: async ({ signal }) =>
      requireData(
        await brokerApi.GET("/api/v1/orders/{id}", {
          signal,
          params: { path: { id } },
        }),
      ),
  });
  const update = (name: string, value: string) =>
    setParams((current) => {
      const next = new URLSearchParams(current);
      next.set(name, value);
      if (name === "status") next.delete("page");
      return next;
    });

  return (
    <>
      <PageHeader
        title="주문 체결 관리"
        breadcrumbs={[{ label: "거래·정산" }, { label: "주문 체결 관리" }]}
      />
      <section className="rounded-2xl border border-line bg-white p-5">
        <h2 className="mb-3 font-bold">주문 목록</h2>
        <label className="mb-3 block">
          주문 상태
          <select
            className="ml-2 rounded border border-line p-1"
            value={status ?? ""}
            onChange={(event) => update("status", event.target.value)}
          >
            <option value="">전체</option>
            {Object.entries(labels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        {orders.isPending && <p role="status">주문을 불러오는 중입니다.</p>}
        {orders.error && <p role="alert">{orders.error.message}</p>}
        {orders.data && (
          <>
            {orders.data.items.length === 0 && <p>조회할 주문이 없습니다.</p>}
            <ul className="divide-y divide-line">
              {orders.data.items.map((order) => (
                <li key={order.orderId}>
                  <button
                    type="button"
                    className="w-full py-3 text-left text-brand"
                    onClick={() => update("id", order.orderId)}
                  >
                    {order.orderId} · {order.side === "BUY" ? "매수" : "매도"} ·{" "}
                    {labels[order.status]}
                  </button>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex gap-3">
              <button
                type="button"
                disabled={page === 0}
                onClick={() => update("page", String(page))}
              >
                이전
              </button>
              <span>{page + 1} 페이지</span>
              <button
                type="button"
                disabled={(page + 1) * pageSize >= orders.data.totalCount}
                onClick={() => update("page", String(page + 2))}
              >
                다음
              </button>
            </div>
          </>
        )}
      </section>
      {id && (
        <section className="mt-4 rounded-2xl border border-line bg-white p-5">
          <h2 className="mb-3 font-bold">주문 상세</h2>
          {detail.isPending && (
            <p role="status">주문 상세를 불러오는 중입니다.</p>
          )}
          {detail.error && <p role="alert">{detail.error.message}</p>}
          {detail.data && (
            <dl className="grid grid-cols-2 gap-2">
              <dt>주문번호</dt>
              <dd>{detail.data.orderId}</dd>
              <dt>주문 수량</dt>
              <dd>{detail.data.quantity}좌</dd>
              <dt>체결 수량</dt>
              <dd>{detail.data.filledQuantity}좌</dd>
              <dt>예약 수량</dt>
              <dd>{detail.data.reservedQuantity}좌</dd>
              <dt>상태</dt>
              <dd>{labels[detail.data.status]}</dd>
            </dl>
          )}
        </section>
      )}
    </>
  );
}
