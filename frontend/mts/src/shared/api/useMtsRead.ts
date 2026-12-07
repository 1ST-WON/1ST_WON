import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/features/auth/hooks/useAuth";

export const listPageSize = 20;

export function useMtsRead<T>(
  key: readonly (string | number)[],
  fetchData: (token: string, signal: AbortSignal) => Promise<T>,
  enabled = true,
  refetchInterval?: number,
) {
  const { session, handleSessionError } = useAuth();
  return useQuery({
    queryKey: ["mts", session?.id ?? "signed-out", ...key],
    enabled: enabled && session !== null,
    retry: false,
    refetchInterval,
    queryFn: async ({ signal }) => {
      if (!session) throw new Error("로그인이 필요해요.");
      try {
        return await fetchData(session.accessToken, signal);
      } catch (error) {
        handleSessionError(session, error);
        throw error;
      }
    },
  });
}
