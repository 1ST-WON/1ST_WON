import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { issuerApi } from "@/shared/api/browser-auth";
import { ApiError, AUTH_REQUIRED } from "@/shared/api/errors";
import {
  isSameIssuerSession,
  rememberIssuerSession,
} from "@/shared/api/sessionGuard";
import { unwrap, useIdempotencyKey } from "@/features/projects/api";
import type { Company } from "./useCompany";

export const REVIEW_POLL_MS = 30_000;
const SESSION_ENDED = "로그인 상태가 바뀌어 확인을 멈췄어요.";

// 자동 확인은 승인 대기 중에만 한다. 화면을 떠나면 훅이 사라져 멈추고, 사용자가 바뀌거나 탭이 숨겨져도 멈춘다.
export function useRegistrationStatus(company: Company) {
  const client = useQueryClient();
  const [started] = useState(rememberIssuerSession);
  const polling = company.status === "PENDING";
  const query = useQuery({
    queryKey: ["registration", company.companyId],
    // 이미 걸린 interval은 사용자가 바뀐 뒤에도 한 번 더 깨어나므로, 그때 요청 자체를 보내지 않는다.
    queryFn: () => {
      if (!isSameIssuerSession(started))
        throw new ApiError(401, AUTH_REQUIRED, SESSION_ENDED);
      return unwrap(
        issuerApi.GET("/api/v1/companies/{companyId}/registration", {
          params: { path: { companyId: company.companyId } },
        }),
      );
    },
    refetchInterval: () =>
      polling && isSameIssuerSession(started) ? REVIEW_POLL_MS : false,
    refetchIntervalInBackground: false,
  });
  const decided = query.data && query.data.status !== company.status;
  useEffect(() => {
    if (decided) void client.invalidateQueries({ queryKey: ["companies"] });
  }, [decided, client]);
  const refresh = () =>
    Promise.all([
      query.refetch(),
      client.invalidateQueries({ queryKey: ["companies"] }),
    ]);
  return { query, refresh };
}

export function useRetryRegistration(companyId: string, onDone: () => void) {
  const client = useQueryClient();
  const key = useIdempotencyKey();
  return useMutation({
    mutationFn: () =>
      unwrap(
        issuerApi.POST("/api/v1/companies/{companyId}/registration-requests", {
          params: {
            path: { companyId },
            header: { "Idempotency-Key": key.current() },
          },
        }),
      ),
    onMutate: rememberIssuerSession,
    onSuccess: async (_data, _input, started) => {
      key.renew();
      if (!isSameIssuerSession(started)) return;
      await Promise.all([
        client.invalidateQueries({ queryKey: ["registration", companyId] }),
        client.invalidateQueries({ queryKey: ["companies"] }),
      ]);
      onDone();
    },
  });
}
