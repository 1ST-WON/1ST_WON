export class BrokerApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string | undefined,
    message: string,
  ) {
    super(message);
  }
}

export function requireData<T>(result: {
  data?: T;
  error?: unknown;
  response: Response;
}): T {
  if (result.data !== undefined) return result.data;
  const error = result.error;
  const detail =
    error && typeof error === "object" && "detail" in error
      ? error.detail
      : undefined;
  const code =
    error && typeof error === "object" && "code" in error
      ? error.code
      : undefined;
  throw new BrokerApiError(
    result.response.status,
    typeof code === "string" ? code : undefined,
    typeof detail === "string"
      ? detail
      : `Broker API 요청에 실패했습니다. (${result.response.status})`,
  );
}
