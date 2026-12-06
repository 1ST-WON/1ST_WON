import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { BrokerApiError } from "@/shared/api/require-data";
import { filingKey, publicationKey } from "@/features/offering-documents/api";
import { workflowKey } from "./api";

export function useWorkflowMutation<Input, Output>(
  submit: (key: string, secondaryKey: string, input: Input) => Promise<Output>,
  resetForm?: () => void,
) {
  const [keys, setKeys] = useState(
    () => [crypto.randomUUID(), crypto.randomUUID()] as const,
  );
  const queryClient = useQueryClient();
  const renew = () => setKeys([crypto.randomUUID(), crypto.randomUUID()]);
  const refresh = () =>
    Promise.all(
      [workflowKey, filingKey, publicationKey].map((queryKey) =>
        queryClient.invalidateQueries({ queryKey }),
      ),
    );
  const mutation = useMutation({
    retry: false,
    mutationFn: (input: Input) => submit(...keys, input),
    onSuccess: async () => {
      renew();
      resetForm?.();
      await refresh();
    },
    onError: async (error) => {
      if (error instanceof BrokerApiError && error.status < 500) {
        if (error.status !== 429) renew();
        if (error.code === "COMMON-005" || error.status === 422)
          await refresh();
      }
    },
  });
  const error = mutation.error;
  const status = error && "status" in error ? error.status : undefined;
  const retry =
    error &&
    (status === undefined ||
      status === 429 ||
      (typeof status === "number" && status >= 500))
      ? mutation.variables
      : undefined;
  return { mutation, retry, forbidden: status === 401 || status === 403 };
}
