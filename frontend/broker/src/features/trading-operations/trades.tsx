import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import Link from "@/shared/ui/Link";
import { WorkspaceTable, WorkspaceTabs } from "@/shared/ui/WorkspacePanels";
import { brokerApi } from "@/shared/api/browser-auth";
import { requireData } from "@/shared/api/require-data";
import {
  date,
  dateFilter,
  Detail,
  Fields,
  type FilterField,
  operationKey,
  pageSize,
  Pager,
  QueryContent,
  queryProps,
  SearchFilters,
  Section,
  Status,
  time,
  units,
  useWorkspace,
  won,
  Workspace,
} from "./workspace";

const tradeFilters: FilterField[] = [
  { name: "no", label: "체결ID", maxLength: 255 },
  { name: "code", label: "종목코드", maxLength: 100 },
  { name: "title", label: "상품명", maxLength: 200 },
  { name: "from", label: "거래 시작일", type: "date" },
  { name: "to", label: "거래 종료일", type: "date" },
];

async function listExecutions(
  page: number,
  filters: {
    orderId?: string;
    tradeId?: string;
    securityCode?: string;
    productName?: string;
    from?: string;
    until?: string;
  } = {},
) {
  return requireData(
    await brokerApi.GET("/api/v1/executions", {
      params: { query: { page, size: pageSize, ...filters } },
    }),
  );
}

type Execution = Awaited<ReturnType<typeof listExecutions>>["items"][number];

const executionColumns = {
  payment: [
    "체결ID",
    "거래일",
    "종목코드",
    "상품명",
    "체결수량",
    "체결가격",
    "거래대금",
    "편도 수수료",
    "매수 차감액",
    "매도 지급액",
    "결제상태",
    "체결시각",
  ],
  transfer: [
    "체결ID",
    "거래일",
    "종목코드",
    "상품명",
    "이전좌수",
    "이전자(매도)",
    "수령자(매수)",
    "operationId",
    "txHash",
    "이전상태",
    "처리일",
  ],
  recon: [
    "체결ID",
    "거래일",
    "종목코드",
    "상품명",
    "이전좌수",
    "operationId",
    "txHash",
    "대사 상태",
  ],
};

function executionCells(row: Execution, mode: keyof typeof executionColumns) {
  const common = [
    row.tradeId,
    date(row.executedAt),
    row.securityCode,
    row.productName,
    units(row.quantity),
  ];
  if (mode === "payment")
    return [
      ...common,
      won(row.price),
      won(row.grossAmount),
      row.buyFee === row.sellFee ? won(row.buyFee) : "",
      won(row.buyerDebit),
      won(row.sellerCredit),
      <Status value={row.cashStatus} />,
      time(row.executedAt),
    ];
  if (mode === "recon")
    return [
      ...common,
      row.operationId ?? "",
      row.txHash ?? "",
      <Status value={row.ledgerStatus} />,
    ];
  return [
    ...common,
    row.sellAccountId,
    row.buyAccountId,
    row.operationId ?? "",
    row.txHash ?? "",
    <Status value={row.chainStatus} />,
    time(row.finalizedAt),
  ];
}

function ExecutionDetails({
  id,
  mode,
}: {
  id: string;
  mode: keyof typeof executionColumns;
}) {
  const query = useQuery({
    queryKey: [...operationKey, "execution", id],
    queryFn: () => listExecutions(0, { tradeId: id }),
  });
  const row = query.data?.items[0];
  const title = {
    payment: "체결 결제 상세",
    transfer: "권리이전 상세",
    recon: "거래대사 상세",
  }[mode];
  return (
    <Detail title={title}>
      <QueryContent {...queryProps(query)}>
        {row ? (
          <div className="grid gap-4 lg:grid-cols-2">
            <Section title={mode === "payment" ? "체결 정보" : "온체인 증빙"}>
              <Fields
                rows={
                  mode === "payment"
                    ? [
                        ["체결ID", id],
                        ["종목코드", row.securityCode],
                        ["상품명", row.productName],
                        ["체결수량", units(row.quantity)],
                        ["체결가격", won(row.price)],
                        ["체결시각", time(row.executedAt)],
                      ]
                    : [
                        ["체결ID", id],
                        ["종목코드", row.securityCode],
                        ["operationId", row.operationId],
                        ["txHash", row.txHash],
                        ["온체인 처리 상태", row.chainStatus],
                        ["이전좌수", units(row.quantity)],
                      ]
                }
              />
            </Section>
            <Section
              title={mode === "payment" ? "대금·수수료 산정" : "계좌부 변동"}
            >
              <Fields
                rows={
                  mode === "payment"
                    ? [
                        ["거래대금", won(row.grossAmount)],
                        ["매수 수수료", won(row.buyFee)],
                        ["매도 수수료", won(row.sellFee)],
                        ["매수 차감액", won(row.buyerDebit)],
                        ["매도 지급액", won(row.sellerCredit)],
                        ["결제 시각", time(row.settledAt)],
                      ]
                    : [
                        ["이전자(매도)", row.sellAccountId],
                        ["수령자(매수)", row.buyAccountId],
                        ["대사 상태", row.ledgerStatus],
                      ]
                }
              />
            </Section>
            <Section
              title={mode === "payment" ? "재원·수량 예약" : "이전 직전 확인"}
            >
              <Fields
                rows={[
                  ["매수 계좌 ID", row.buyAccountId],
                  ["매도 계좌 ID", row.sellAccountId],
                ]}
              />
            </Section>
            <Section title={mode === "payment" ? "결제 단계" : "이전 단계"}>
              <Fields
                rows={[
                  ["체결 상태", row.status],
                  ["결제 상태", row.cashStatus],
                  ["이전 상태", row.chainStatus],
                  ["원장 상태", row.ledgerStatus],
                ]}
              />
            </Section>
          </div>
        ) : (
          <p>체결을 찾을 수 없습니다.</p>
        )}
      </QueryContent>
    </Detail>
  );
}

export function TradeScreen({ variant }: { variant: "payment" | "transfer" }) {
  const workspace = useWorkspace();
  const mode =
    variant === "transfer" && workspace.params.get("view") === "recon"
      ? "recon"
      : variant;
  const filters = {
    tradeId: workspace.params.get("no") || undefined,
    securityCode: workspace.params.get("code") || undefined,
    productName: workspace.params.get("title") || undefined,
    ...dateFilter(workspace.params),
  };
  const query = useQuery({
    queryKey: [...operationKey, "executions", workspace.page, filters],
    queryFn: () => listExecutions(workspace.page, filters),
  });
  const selectedId = workspace.id || query.data?.items[0]?.tradeId || "";
  const navigation = variant === "transfer" && (
    <nav aria-label="업무 구분" className="flex gap-2">
      {[
        ["권리이전 관리", "/rights-transfers", mode === "transfer"],
        ["거래대사 관리", "/rights-transfers?view=recon", mode === "recon"],
      ].map(([label, href, active]) => (
        <Link
          key={String(href)}
          href={String(href)}
          aria-current={active ? "page" : undefined}
          className={`flex h-11 items-center rounded-lg border bg-white px-6 text-body font-bold ${active ? "border-accent text-accent" : "border-line"}`}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
  return (
    <Workspace
      title={
        variant === "payment"
          ? "거래대금·수수료 결제 관리"
          : "권리이전 및 거래 대사"
      }
      group="거래·정산"
      listTitle={
        mode === "payment"
          ? "체결 결제 목록"
          : mode === "recon"
            ? "거래대사 목록"
            : "권리이전 목록"
      }
      columns={executionColumns[mode]}
      rows={(query.data?.items ?? []).map((item) => ({
        id: item.tradeId,
        cells: executionCells(item, mode),
      }))}
      total={query.data?.totalCount ?? 0}
      {...queryProps(query)}
      workspace={workspace}
      selectedId={selectedId}
      navigation={navigation}
      filters={<SearchFilters fields={tradeFilters} workspace={workspace} />}
    >
      {selectedId && <ExecutionDetails id={selectedId} mode={mode} />}
    </Workspace>
  );
}

const orderStatuses = {
  RECEIVED: "접수",
  ROUTING: "전송 중",
  OPEN: "미체결",
  PARTIALLY_FILLED: "부분 체결",
  FILLED: "체결 완료",
  CANCEL_PENDING: "취소 처리 중",
  CANCELLED: "취소",
  REJECTED: "거절",
};

const sides = { BUY: "매수", SELL: "매도" };
const orderFilters: FilterField[] = [
  {
    name: "no",
    label: "주문번호",
    maxLength: 36,
    pattern: "[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}",
  },
  { name: "code", label: "종목코드", maxLength: 100 },
  { name: "title", label: "상품명", maxLength: 200 },
  { name: "side", label: "주문구분", options: sides },
  { name: "from", label: "주문 시작일", type: "date" },
  { name: "to", label: "주문 종료일", type: "date" },
];

async function listOrders(
  page: number,
  status: string,
  params: URLSearchParams,
) {
  const rawSide = params.get("side") ?? "";
  const side = Object.hasOwn(sides, rawSide)
    ? (rawSide as keyof typeof sides)
    : undefined;
  const selected = Object.hasOwn(orderStatuses, status)
    ? (status as keyof typeof orderStatuses)
    : undefined;
  return requireData(
    await brokerApi.GET("/api/v1/orders", {
      params: {
        query: {
          page,
          size: pageSize,
          status: selected,
          side,
          orderId: params.get("no") || undefined,
          securityCode: params.get("code") || undefined,
          productName: params.get("title") || undefined,
          ...dateFilter(params),
        },
      },
    }),
  );
}

function OrderExecutions({ id }: { id: string }) {
  const [page, setPage] = useState(0);
  const query = useQuery({
    queryKey: [...operationKey, "order-executions", id, page],
    queryFn: () => listExecutions(page, { orderId: id }),
  });
  return (
    <QueryContent {...queryProps(query)}>
      <WorkspaceTable
        columns={["체결ID", "체결수량", "체결가격", "체결상태", "체결시각"]}
        rows={(query.data?.items ?? []).map((item) => ({
          id: item.tradeId,
          cells: [
            <Link
              key={item.tradeId}
              href={`/trade-payments?id=${encodeURIComponent(item.tradeId)}`}
              className="text-brand underline"
            >
              {item.tradeId}
            </Link>,
            units(item.quantity),
            won(item.price),
            item.status,
            time(item.executedAt),
          ],
        }))}
      />
      <Pager page={page} total={query.data?.totalCount ?? 0} change={setPage} />
    </QueryContent>
  );
}

function OrderDetails({ id }: { id: string }) {
  const query = useQuery({
    queryKey: [...operationKey, "order", id],
    queryFn: async () =>
      requireData(
        await brokerApi.GET("/api/v1/orders/{id}", {
          params: { path: { id } },
        }),
      ),
  });
  const order = query.data;
  return (
    <Detail title="주문 상세">
      <QueryContent {...queryProps(query)}>
        {order && (
          <WorkspaceTabs
            tabs={[
              {
                label: "기본 정보",
                content: (
                  <Fields
                    rows={[
                      ["주문번호", order.orderId],
                      ["종목코드", order.securityCode],
                      ["상품명", order.productName],
                      ["주문구분", order.side === "BUY" ? "매수" : "매도"],
                      ["주문수량", units(order.quantity)],
                      ["주문단가", won(order.limitPrice)],
                      ["체결수량", units(order.filledQuantity)],
                      ["미체결수량", units(order.remainingQuantity)],
                      ["예약수량", units(order.reservedQuantity)],
                      ["체결상태", orderStatuses[order.status]],
                      ["주문시각", time(order.createdAt)],
                    ]}
                  />
                ),
              },
              { label: "체결 내역", content: <OrderExecutions id={id} /> },
              {
                label: "정정·취소 이력",
                content: (
                  <Fields
                    rows={[
                      ["취소 수량", units(order.canceledQuantity)],
                      ["정정·취소 시각", ""],
                    ]}
                  />
                ),
              },
              {
                label: "투자자 정보",
                content: (
                  <Fields
                    rows={[
                      ["투자 계좌 ID", order.accountId],
                      ["투자자명", ""],
                    ]}
                  />
                ),
              },
            ]}
          />
        )}
      </QueryContent>
    </Detail>
  );
}

export function OrdersScreen() {
  const workspace = useWorkspace();
  const query = useQuery({
    queryKey: [
      ...operationKey,
      "orders",
      workspace.page,
      workspace.status,
      ...orderFilters.map(({ name }) => workspace.params.get(name)),
    ],
    queryFn: () =>
      listOrders(workspace.page, workspace.status, workspace.params),
  });
  const selectedId = workspace.id || query.data?.items[0]?.orderId || "";
  return (
    <Workspace
      title="주문·체결 관리"
      group="거래·정산"
      listTitle="주문 목록"
      statuses={orderStatuses}
      filters={<SearchFilters fields={orderFilters} workspace={workspace} />}
      columns={[
        "주문번호",
        "종목코드",
        "상품명",
        "주문구분",
        "주문수량",
        "주문단가",
        "체결수량",
        "미체결수량",
        "체결상태",
        "주문시각",
      ]}
      rows={(query.data?.items ?? []).map((item) => ({
        id: item.orderId,
        cells: [
          item.orderId,
          item.securityCode,
          item.productName,
          item.side === "BUY" ? "매수" : "매도",
          units(item.quantity),
          won(item.limitPrice),
          units(item.filledQuantity),
          units(item.remainingQuantity),
          <Status value={item.status} label={orderStatuses[item.status]} />,
          time(item.createdAt),
        ],
      }))}
      total={query.data?.totalCount ?? 0}
      {...queryProps(query)}
      workspace={workspace}
      selectedId={selectedId}
    >
      {selectedId && <OrderDetails key={selectedId} id={selectedId} />}
    </Workspace>
  );
}
