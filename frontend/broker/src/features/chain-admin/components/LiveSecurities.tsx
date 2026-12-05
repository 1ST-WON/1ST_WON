import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { brokerApi } from "@/shared/api/browser-auth";
import { requireData } from "@/shared/api/require-data";
import { PageHeader } from "@/shared/ui/PageHeader";

const createInput = z.object({
  offeringId: z.uuid(),
  securityCode: z.string().trim().min(1).max(100),
  name: z.string().trim().min(1).max(200),
});
const pageSize = 20;
const address = z
  .string()
  .trim()
  .regex(/^0x[0-9a-fA-F]{40}$/);
const hash = z
  .string()
  .trim()
  .regex(/^0x[0-9a-fA-F]{64}$/);
const contractAddresses = z.object({
  identityRegistry: address,
  identityRegistryStorage: address,
  trustedIssuersRegistry: address,
  claimTopicsRegistry: address,
  compliance: address,
  initialIssuance: address,
  tradeSettlement: address,
  finalRedemption: address,
});
const chainInput = z.object({
  factorySalt: hash,
  tokenAddress: address,
  contractAddresses,
  creationTxHash: hash,
  setupTxHashes: z
    .string()
    .trim()
    .transform((value) => value.split(/[\s,]+/))
    .pipe(z.array(hash).min(1)),
});

function ChainRegistration({ securityId }: { securityId: string }) {
  const queryClient = useQueryClient();
  const [key, setKey] = useState(() => crypto.randomUUID());
  const form = useForm<z.input<typeof chainInput>>();
  const queryKey = ["broker-chain-registration", securityId];
  const registration = useQuery({
    queryKey,
    queryFn: async ({ signal }) => {
      const result = await brokerApi.GET(
        "/api/v1/securities/{id}/chain-registration",
        {
          signal,
          params: { path: { id: securityId } },
        },
      );
      return result.response.status === 404 ? null : requireData(result);
    },
    refetchInterval: (query) =>
      query.state.data?.status === "PENDING" ? 5000 : false,
  });
  const register = useMutation({
    mutationFn: async (body: z.output<typeof chainInput>) =>
      requireData(
        await brokerApi.POST("/api/v1/securities/{id}/chain-registrations", {
          body,
          params: {
            path: { id: securityId },
            header: { "Idempotency-Key": key },
          },
        }),
      ),
    onSuccess: () => {
      setKey(crypto.randomUUID());
      form.reset();
      void queryClient.invalidateQueries({ queryKey });
    },
  });
  const fieldClass = "mt-1 block w-full rounded border border-line p-1";

  return (
    <div className="space-y-3">
      <h3 className="font-bold">온체인 등록</h3>
      {registration.isPending && (
        <p role="status">등록 상태를 확인하는 중입니다.</p>
      )}
      {registration.error && <p role="alert">{registration.error.message}</p>}
      {registration.data && (
        <p>
          등록 상태 {registration.data.status} · 작업 상태{" "}
          {registration.data.operationStatus}
        </p>
      )}
      {registration.data === null && (
        <form
          className="grid grid-cols-1 gap-3 md:grid-cols-2"
          onSubmit={form.handleSubmit((values) => {
            const parsed = chainInput.safeParse(values);
            if (parsed.success) register.mutate(parsed.data);
            else
              form.setError("root", {
                message: "컨트랙트 주소와 배포 거래 해시를 확인해 주세요.",
              });
          })}
        >
          <label>
            Factory Salt
            <input className={fieldClass} {...form.register("factorySalt")} />
          </label>
          <label>
            토큰 주소
            <input className={fieldClass} {...form.register("tokenAddress")} />
          </label>
          {contractAddresses.keyof().options.map((name) => (
            <label key={name}>
              {name}
              <input
                className={fieldClass}
                {...form.register(`contractAddresses.${name}`)}
              />
            </label>
          ))}
          <label>
            생성 거래 해시
            <input
              className={fieldClass}
              {...form.register("creationTxHash")}
            />
          </label>
          <label>
            설정 거래 해시(쉼표 또는 줄바꿈으로 구분)
            <textarea
              className={fieldClass}
              {...form.register("setupTxHashes")}
            />
          </label>
          {form.formState.errors.root && (
            <p role="alert">{form.formState.errors.root.message}</p>
          )}
          {register.error && <p role="alert">{register.error.message}</p>}
          {register.isSuccess && (
            <p role="status">컨트랙트 등록 요청을 접수했습니다.</p>
          )}
          <button
            className="w-fit rounded bg-brand px-4 py-2 text-white"
            type="submit"
            disabled={register.isPending || register.isSuccess}
          >
            배포 결과 등록
          </button>
        </form>
      )}
    </div>
  );
}

function SecurityCreate({ onCreated }: { onCreated: (id: string) => void }) {
  const queryClient = useQueryClient();
  const [key, setKey] = useState(() => crypto.randomUUID());
  const form = useForm<z.input<typeof createInput>>();
  const create = useMutation({
    mutationFn: async (body: z.output<typeof createInput>) =>
      requireData(
        await brokerApi.POST("/api/v1/securities", {
          body,
          params: { header: { "Idempotency-Key": key } },
        }),
      ),
    onSuccess: (created) => {
      setKey(crypto.randomUUID());
      form.reset();
      onCreated(created.securityId);
      void queryClient.invalidateQueries({ queryKey: ["broker-securities"] });
    },
  });

  return (
    <form
      className="grid gap-3"
      onSubmit={form.handleSubmit((values) => {
        const parsed = createInput.safeParse(values);
        if (parsed.success) {
          create.mutate(parsed.data);
        } else {
          form.setError("root", {
            message: "공모 UUID, 종목 코드, 종목명을 확인해 주세요.",
          });
        }
      })}
    >
      <label>
        공모 ID
        <input
          className="ml-2 rounded border border-line p-1"
          {...form.register("offeringId")}
        />
      </label>
      <label>
        종목 코드
        <input
          className="ml-2 rounded border border-line p-1"
          {...form.register("securityCode")}
        />
      </label>
      <label>
        종목명
        <input
          className="ml-2 rounded border border-line p-1"
          {...form.register("name")}
        />
      </label>
      {form.formState.errors.root && (
        <p role="alert">{form.formState.errors.root.message}</p>
      )}
      {create.error && <p role="alert">{create.error.message}</p>}
      <button
        className="w-fit rounded bg-brand px-4 py-2 text-white"
        type="submit"
        disabled={create.isPending}
      >
        {create.isPending ? "등록 중…" : "종목 생성"}
      </button>
    </form>
  );
}

export function LiveSecurities() {
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState("");
  const securities = useQuery({
    queryKey: ["broker-securities", page],
    queryFn: async ({ signal }) =>
      requireData(
        await brokerApi.GET("/api/v1/securities", {
          signal,
          params: { query: { page, size: pageSize } },
        }),
      ),
  });
  const detail = useQuery({
    queryKey: ["broker-security", selected],
    enabled: Boolean(selected),
    queryFn: async ({ signal }) =>
      requireData(
        await brokerApi.GET("/api/v1/securities/{id}", {
          signal,
          params: { path: { id: selected } },
        }),
      ),
  });

  return (
    <>
      <PageHeader
        title="종목·컨트랙트 등록"
        breadcrumbs={[{ label: "종목·컨트랙트 등록" }]}
      />
      <section className="space-y-3 rounded-2xl border border-line bg-white p-5">
        <h2 className="font-bold">종목 목록</h2>
        {securities.isPending && <p role="status">종목을 불러오는 중입니다.</p>}
        {securities.error && <p role="alert">{securities.error.message}</p>}
        {securities.data && (
          <>
            {securities.data.items.length === 0 && (
              <p>조회할 종목이 없습니다.</p>
            )}
            <ul className="divide-y divide-line">
              {securities.data.items.map((security) => (
                <li key={security.securityId}>
                  <button
                    type="button"
                    className="w-full py-3 text-left text-brand"
                    onClick={() => setSelected(security.securityId)}
                  >
                    {security.securityCode} · {security.name}
                  </button>
                </li>
              ))}
            </ul>
            <div className="flex gap-3">
              <button
                type="button"
                disabled={page === 0}
                onClick={() => setPage(page - 1)}
              >
                이전
              </button>
              <span>{page + 1} 페이지</span>
              <button
                type="button"
                disabled={(page + 1) * pageSize >= securities.data.totalCount}
                onClick={() => setPage(page + 1)}
              >
                다음
              </button>
            </div>
          </>
        )}
      </section>
      {selected && (
        <section className="mt-4 space-y-3 rounded-2xl border border-line bg-white p-5">
          <h2 className="font-bold">종목 상세</h2>
          {detail.isPending && <p role="status">종목을 불러오는 중입니다.</p>}
          {detail.error && <p role="alert">{detail.error.message}</p>}
          {detail.data && (
            <>
              <dl className="grid grid-cols-2 gap-2">
                <dt>종목명</dt>
                <dd>{detail.data.name}</dd>
                <dt>종목 코드</dt>
                <dd>{detail.data.securityCode}</dd>
                <dt>발행 상태</dt>
                <dd>{detail.data.lifecycleStatus}</dd>
                <dt>거래 상태</dt>
                <dd>{detail.data.tradingStatus}</dd>
              </dl>
              <ChainRegistration key={selected} securityId={selected} />
            </>
          )}
        </section>
      )}
      <section className="mt-4 space-y-3 rounded-2xl border border-line bg-white p-5">
        <h2 className="font-bold">종목 생성</h2>
        <SecurityCreate onCreated={setSelected} />
      </section>
    </>
  );
}
