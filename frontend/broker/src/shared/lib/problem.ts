const TITLES: Record<number, string> = {
  400: "Bad Request",
  401: "Unauthorized",
  403: "Forbidden",
  404: "Not Found",
  409: "Conflict",
  422: "Unprocessable Entity",
  429: "Too Many Requests",
  500: "Internal Server Error",
  503: "Service Unavailable",
};

/** RFC 9457 Problem Details + code (Code Convention 2절 API 응답 형식) */
export function problem(
  status: number,
  detail: string,
  instance: string,
  code: string,
) {
  return Response.json(
    {
      type: "about:blank",
      title: TITLES[status] ?? "Error",
      status,
      detail,
      instance,
      code,
    },
    { status, headers: { "Content-Type": "application/problem+json" } },
  );
}
