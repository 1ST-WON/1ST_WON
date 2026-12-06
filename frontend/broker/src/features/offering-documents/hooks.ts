import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { BrokerApiError } from "@/shared/api/require-data";
import { filingKey, publicationKey } from "./api";

export const pageSize = 20;

export function useOfferingSelection<Status extends string>(
  allowedStatuses: readonly Status[],
) {
  const [params, setParams] = useSearchParams();
  const id = params.get("id") ?? "";
  const status = allowedStatuses.find(
    (value) => value === params.get("status"),
  );
  const rawPage = Number(params.get("page"));
  const page = Number.isSafeInteger(rawPage) && rawPage > 1 ? rawPage - 1 : 0;

  function update(name: string, value: string) {
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (value) next.set(name, value);
      else next.delete(name);
      if (name === "status") next.delete("page");
      return next;
    });
  }

  return { id, status, page, update };
}

export function useDocumentMutation<Input, Output>(
  submit: (key: string, input: Input) => Promise<Output>,
) {
  const queryClient = useQueryClient();
  const [key, setKey] = useState(() => crypto.randomUUID());
  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: filingKey }),
      queryClient.invalidateQueries({ queryKey: publicationKey }),
    ]);
  };
  const mutation = useMutation({
    retry: false,
    mutationFn: (input: Input) => submit(key, input),
    onSuccess: async () => {
      setKey(crypto.randomUUID());
      await refresh();
    },
    onError: async (error) => {
      if (error instanceof BrokerApiError && error.code === "COMMON-005") {
        setKey(crypto.randomUUID());
        await refresh();
      }
    },
  });
  const error = mutation.error;
  const status = error && "status" in error ? error.status : undefined;

  return {
    mutation,
    forbidden: status === 401 || status === 403,
    retryInput:
      error &&
      (status === undefined || (typeof status === "number" && status >= 500))
        ? mutation.variables
        : undefined,
  };
}
