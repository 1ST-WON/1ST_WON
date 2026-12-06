import createClient from "openapi-fetch";
import type { paths } from "./schema";

export const mtsApi = createClient<paths>({
  baseUrl: import.meta.env.VITE_MTS_API_BASE_URL || import.meta.env.BASE_URL,
});

export class MtsApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string | undefined,
    detail: string,
  ) {
    super(detail);
  }
}

export function apiError(response: Response, problem: unknown) {
  const detail =
    problem && typeof problem === "object" && "detail" in problem
      ? problem.detail
      : undefined;
  const code =
    problem && typeof problem === "object" && "code" in problem
      ? problem.code
      : undefined;
  return new MtsApiError(
    response.status,
    typeof code === "string" ? code : undefined,
    typeof detail === "string" && detail
      ? detail
      : "요청을 처리하지 못했어요. 다시 시도해 주세요.",
  );
}

export function requestMessage(error: unknown) {
  return error instanceof MtsApiError
    ? error.message
    : "서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.";
}

export function bearer(accessToken: string) {
  return { Authorization: `Bearer ${accessToken}` };
}
