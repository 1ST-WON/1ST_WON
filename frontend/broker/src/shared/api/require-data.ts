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
  throw new Error(
    typeof detail === "string"
      ? detail
      : `Broker API 요청에 실패했습니다. (${result.response.status})`,
  );
}
