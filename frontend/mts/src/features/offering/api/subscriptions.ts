import {
  apiError,
  bearer,
  mtsApi,
  MtsApiError,
  requestMessage,
} from "@/shared/api/client";
import { listPageSize } from "@/shared/api/useMtsRead";
import type { paths } from "@/shared/api/schema";

type AcknowledgmentBody =
  paths["/api/v1/offerings/{id}/disclosure-acknowledgments"]["post"]["requestBody"]["content"]["application/json"];
type ApplicationBody =
  paths["/api/v1/offerings/{id}/subscriptions"]["post"]["requestBody"]["content"]["application/json"];
export type SubscriptionReceipt = Awaited<ReturnType<typeof applySubscription>>;
export type SubscriptionRecord = Awaited<ReturnType<typeof getSubscription>>;

export async function acknowledgeDisclosure(
  token: string,
  id: string,
  key: string,
  body: AcknowledgmentBody,
) {
  const { data, error, response } = await mtsApi.POST(
    "/api/v1/offerings/{id}/disclosure-acknowledgments",
    {
      headers: bearer(token),
      params: { path: { id }, header: { "Idempotency-Key": key } },
      body,
    },
  );
  if (!data) throw apiError(response, error);
  return data;
}

export async function applySubscription(
  token: string,
  id: string,
  key: string,
  body: ApplicationBody,
) {
  const { data, error, response } = await mtsApi.POST(
    "/api/v1/offerings/{id}/subscriptions",
    {
      headers: bearer(token),
      params: { path: { id }, header: { "Idempotency-Key": key } },
      body,
    },
  );
  if (!data) throw apiError(response, error);
  return data;
}

export async function listSubscriptions(
  token: string,
  page: number,
  signal: AbortSignal,
  offeringId?: string,
) {
  const { data, error, response } = await mtsApi.GET("/api/v1/subscriptions", {
    headers: bearer(token),
    params: { query: { page, size: listPageSize, offeringId } },
    signal,
  });
  if (!data) throw apiError(response, error);
  return data;
}

export async function getSubscription(
  token: string,
  id: string,
  signal: AbortSignal,
) {
  const { data, error, response } = await mtsApi.GET(
    "/api/v1/subscriptions/{id}",
    {
      headers: bearer(token),
      params: { path: { id } },
      signal,
    },
  );
  if (!data) throw apiError(response, error);
  return data;
}

const subscriptionStatuses = {
  RECEIVED: "접수",
  VALID: "접수 완료",
  INVALID: "청약 무효",
  ALLOCATED: "배정 완료",
  NOT_ALLOCATED: "미배정",
  COMPLETED: "청약 완료",
  CANCELLED: "청약 취소",
};

const paymentStatuses: Record<string, string> = {
  PENDING: "납입 대기",
  RESERVED: "증거금 예약",
  PAID: "납입 완료",
  REFUNDED: "환불 완료",
  PARTIALLY_REFUNDED: "일부 환불",
  FAILED: "납입 실패",
};

export function hasAcceptedSubscription(records: SubscriptionRecord[]) {
  return records.some(
    ({ status }) =>
      status === "RECEIVED" ||
      status === "VALID" ||
      status === "ALLOCATED" ||
      status === "COMPLETED",
  );
}

export function subscriptionStatus(status: SubscriptionRecord["status"]) {
  return subscriptionStatuses[status];
}

export function subscriptionPaymentStatus(status: string | null) {
  return status === null ? "미확정" : (paymentStatuses[status] ?? status);
}

const subscriptionErrors: Record<string, string> = {
  "COMMON-003": "본인의 청약 가능 계좌를 사용해 주세요.",
  "OFFER-002": "지금은 청약 접수 기간이 아니에요.",
  "OFFER-003": "투자자별 청약 한도를 초과했어요.",
  "OFFER-004":
    "투자설명서 버전이 바뀌었어요. 최신 설명서를 다시 확인해 주세요.",
  "OFFER-005": "이미 청약한 상품이에요. 내 청약 내역을 확인해 주세요.",
  "COMMON-006":
    "이미 사용한 요청입니다. 내 청약 내역에서 접수 여부를 확인해 주세요.",
};

export function reasonMessage(code: string) {
  return code === "COMMON-007"
    ? "현재 계좌로는 청약할 수 없어요."
    : (subscriptionErrors[code] ?? "청약 자격 조건을 충족하지 못했어요.");
}

export function subscriptionError(error: unknown, applying: boolean) {
  if (!(error instanceof MtsApiError)) return requestMessage(error);
  if (applying && error.code === "COMMON-007") return "청약 증거금이 부족해요.";
  return subscriptionErrors[error.code ?? ""] ?? requestMessage(error);
}
