import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef, useState, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { useForm } from "react-hook-form";

import { z } from "zod";
import { Badge, type BadgeTone } from "@/shared/ui/Badge";
import { RefreshIcon, SearchIcon } from "@/shared/ui/icons";
import { formatKstDate, formatKstDateTime } from "@/shared/lib/datetime";
import { formatUnits, formatWon } from "@/shared/lib/money";
import { PageHeader } from "@/shared/ui/PageHeader";
import {
  WorkspaceDialog,
  WorkspaceStatusTabs,
  WorkspaceTable,
} from "@/shared/ui/WorkspacePanels";
import { inputClass } from "@/shared/ui/form";

export const operationKey = ["trading-operations"];
export const pageSize = 20;
const panel = "rounded-2xl border border-line bg-white p-5 shadow-card";
export const button =
  "rounded-lg border border-line bg-white px-4 py-2 font-bold text-brand disabled:opacity-50";
export const won = (value?: string | null) =>
  value == null ? "" : formatWon(value);
export const units = (value?: string | null) =>
  value == null ? "" : formatUnits(value);
export const time = (value?: string | null) =>
  value ? formatKstDateTime(value) : "";
export const date = (value?: string | null) =>
  value ? formatKstDate(value) : "";

export function useWorkspace() {
  const [params, setParams] = useSearchParams();
  const rawPage = Number(params.get("page"));
  const page = Number.isSafeInteger(rawPage) && rawPage > 0 ? rawPage - 1 : 0;
  function update(values: Record<string, string>) {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(values)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    setParams(next);
  }
  return {
    params,
    page,
    update,
    id: params.get("id") ?? "",
    status: params.get("status") ?? "",
  };
}

export function ErrorNotice({
  error,
  retry,
}: {
  error: Error;
  retry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="my-3 rounded-lg bg-red-50 p-3 text-body text-red-800"
    >
      {error.message}
      {retry && (
        <button type="button" className="ml-3 underline" onClick={retry}>
          다시 조회
        </button>
      )}
    </div>
  );
}

export function Fields({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="grid gap-3 sm:grid-cols-2">
      {rows.map(([label, value]) => (
        <div key={label} className="rounded-lg border border-line px-4 py-3">
          <dt className="text-small text-muted">{label}</dt>
          <dd className="min-h-5 break-all text-body font-medium">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Detail({
  title,
  actions,
  children,
}: {
  title: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section id="detail" className={panel}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-title-lg font-bold">{title}</h2>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
      {children}
    </section>
  );
}

export function Section({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) {
  return (
    <section className="rounded-xl border border-line p-4">
      <h3 className="mb-3 text-lead font-bold">{title}</h3>
      {children}
    </section>
  );
}

export function Pager({
  page,
  total,
  change,
}: {
  page: number;
  total: number;
  change: (page: number) => void;
}) {
  return (
    <div className="mt-3 flex items-center justify-end gap-3 text-small">
      <button
        type="button"
        className={button}
        disabled={page === 0}
        onClick={() => change(page - 1)}
      >
        이전
      </button>
      <span>
        {page + 1} / {Math.max(1, Math.ceil(total / pageSize))}
      </span>
      <button
        type="button"
        className={button}
        disabled={(page + 1) * pageSize >= total}
        onClick={() => change(page + 1)}
      >
        다음
      </button>
    </div>
  );
}

type TableProps = {
  title: string;
  group: string;
  listTitle: string;
  columns: string[];
  rows: { id: string; cells: ReactNode[] }[];
  total: number;
  loading: boolean;
  error: Error | null;
  retry: () => void;
  workspace: ReturnType<typeof useWorkspace>;
  selectedId: string;
  statuses?: Record<string, string>;
  navigation?: ReactNode;
  filters?: ReactNode;
  children?: ReactNode;
};

export function Workspace({
  title,
  group,
  listTitle,
  columns,
  rows,
  total,
  loading,
  error,
  retry,
  workspace,
  selectedId,
  statuses,
  navigation,
  filters,
  children,
}: TableProps) {
  return (
    <>
      <PageHeader
        title={title}
        breadcrumbs={[
          { label: "홈", href: "/" },
          { label: group },
          { label: title },
        ]}
      />
      {navigation}
      {statuses && (
        <WorkspaceStatusTabs
          labels={statuses}
          value={workspace.status}
          onChange={(status) => workspace.update({ status, page: "", id: "" })}
        />
      )}
      {filters}
      <section className={panel} data-operation-list>
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-title font-bold">{listTitle}</h2>
          <span className="text-small text-muted">총 {total}건</span>
        </div>
        {loading ? (
          <p role="status">조회 중입니다.</p>
        ) : error ? (
          <ErrorNotice error={error} retry={retry} />
        ) : (
          <WorkspaceTable
            columns={columns}
            rows={rows.map(({ id, cells }) => ({
              id,
              cells: cells.map((cell) => cell ?? ""),
            }))}
            selectedId={selectedId}
            onSelect={(id) => workspace.update({ id })}
          />
        )}
        <Pager
          page={workspace.page}
          total={total}
          change={(page) =>
            workspace.update({ page: String(page + 1), id: "" })
          }
        />
      </section>
      {children}
    </>
  );
}

export function queryProps(query: {
  isPending: boolean;
  error: Error | null;
  refetch: () => unknown;
}) {
  return {
    loading: query.isPending,
    error: query.error,
    retry: () => {
      void query.refetch();
    },
  };
}

export function QueryContent({
  loading,
  error,
  retry,
  children,
}: {
  loading: boolean;
  error: Error | null;
  retry: () => void;
  children: ReactNode;
}) {
  if (loading) return <p role="status">조회 중입니다.</p>;
  if (error) return <ErrorNotice error={error} retry={retry} />;
  return children;
}

export type ActionInput = {
  name: string;
  label: string;
  type?: string;
  validate: z.ZodType<string>;
};

export function Action({
  label,
  inputs = [],
  run,
}: {
  label: string;
  inputs?: ActionInput[];
  run: (values: Record<string, string>, key: string) => Promise<unknown>;
}) {
  const [open, setOpen] = useState(false);
  const attempt = useRef<{ payload: string; key: string } | null>(null);
  function submit(values: Record<string, string>) {
    const payload = JSON.stringify(values);
    if (attempt.current?.payload !== payload)
      attempt.current = { payload, key: crypto.randomUUID() };
    return run(values, attempt.current.key).then((result) => {
      attempt.current = null;
      return result;
    });
  }
  return (
    <>
      <button type="button" className={button} onClick={() => setOpen(true)}>
        {label}
      </button>
      {open && (
        <ActionDialog
          label={label}
          inputs={inputs}
          submit={submit}
          close={() => setOpen(false)}
        />
      )}
    </>
  );
}

function ActionDialog({
  label,
  inputs,
  submit,
  close,
}: {
  label: string;
  inputs: ActionInput[];
  submit: (values: Record<string, string>) => Promise<unknown>;
  close: () => void;
}) {
  const cache = useQueryClient();
  const pending = useRef(false);
  const form = useForm<Record<string, string>>({
    defaultValues: Object.fromEntries(inputs.map(({ name }) => [name, ""])),
  });
  const mutation = useMutation({
    mutationFn: submit,
    onSuccess: async () => {
      await cache.invalidateQueries({ queryKey: operationKey });
      close();
    },
  });

  return (
    <WorkspaceDialog
      title={label}
      onClose={() => {
        if (!pending.current) close();
      }}
    >
      <form
        className="space-y-4"
        onSubmit={form.handleSubmit((values) => {
          if (pending.current) return;
          pending.current = true;
          mutation.mutate(values, {
            onSettled: () => {
              pending.current = false;
            },
          });
        })}
      >
        {inputs.map(({ name, label, type, validate }) => (
          <label className="block space-y-1 text-body" key={name}>
            <span>{label}</span>
            <input
              {...form.register(name, {
                validate: (value) => {
                  const result = validate.safeParse(value);
                  return (
                    result.success ||
                    result.error.issues[0]?.message ||
                    "입력값을 확인해 주세요."
                  );
                },
              })}
              className={inputClass}
              type={type}
              disabled={mutation.isPending}
            />
            {form.formState.errors[name]?.message && (
              <span className="block text-red-800">
                {form.formState.errors[name]?.message}
              </span>
            )}
          </label>
        ))}
        {mutation.error && <ErrorNotice error={mutation.error} />}
        <button type="submit" className={button} disabled={mutation.isPending}>
          {mutation.isPending ? "처리 중" : label}
        </button>
      </form>
    </WorkspaceDialog>
  );
}

export const reasonInput = (max: number, label = "사유"): ActionInput => ({
  name: "reason",
  label,
  validate: z.string().trim().min(1, "사유를 입력해 주세요.").max(max),
});

export const txHashInput: ActionInput = {
  name: "txHash",
  label: "트랜잭션 해시",
  validate: z
    .string()
    .regex(/^0x[0-9a-fA-F]{64}$/, "트랜잭션 해시를 확인해 주세요."),
};

const stateLabels: Record<string, string> = {
  PENDING: "대기",
  PROCESSING: "처리 중",
  RESERVED: "예약",
  SETTLED: "결제 완료",
  COMPLETED: "완료",
  FAILED: "실패",
  ON_HOLD: "보류",
  FINALIZED: "확정",
  REVERTED: "실패",
  UNKNOWN: "확인 필요",
  MINED: "블록 포함",
  SUBMITTED: "제출",
  APPLIED: "반영 완료",
  MISMATCH: "불일치",
  PREPARING: "준비",
  BLOCKED: "차단",
  PAUSING: "거래 정지 중",
  WAITING_APPROVAL: "승인 대기",
  REDEEMING: "소멸 중",
  RECONCILING: "대사 중",
  PAID: "지급 완료",
  ZERO_AMOUNT: "지급액 없음",
};

export function Status({
  value,
  label,
}: {
  value?: string | null;
  label?: string;
}) {
  if (!value) return null;
  const tone: BadgeTone = [
    "FAILED",
    "MISMATCH",
    "REVERTED",
    "REJECTED",
    "BLOCKED",
  ].includes(value)
    ? "red"
    : ["PENDING", "ON_HOLD", "RESERVED", "SUSPENDED"].includes(value)
      ? "amber"
      : "blue";
  return <Badge tone={tone}>{label ?? stateLabels[value] ?? value}</Badge>;
}

export type FilterField = {
  name: string;
  label: string;
  type?: "date";
  maxLength?: number;
  options?: Record<string, string>;
  pattern?: string;
};

export function SearchFilters({
  fields,
  workspace,
}: {
  fields: FilterField[];
  workspace: ReturnType<typeof useWorkspace>;
}) {
  const values = fields.map(({ name }) => workspace.params.get(name) ?? "");
  return (
    <form
      key={JSON.stringify(values)}
      className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-2xl border border-line bg-white px-6 py-4 shadow-card"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        workspace.update({
          ...Object.fromEntries(
            fields.map(({ name }) => [
              name,
              String(form.get(name) ?? "").trim(),
            ]),
          ),
          id: "",
          page: "",
        });
      }}
    >
      {fields.map(
        ({ name, label, type, maxLength, options, pattern }, index) => (
          <label
            key={name}
            className="flex items-center gap-3 text-body font-bold"
          >
            {label}
            {options ? (
              <select
                className={inputClass}
                name={name}
                defaultValue={values[index]}
              >
                <option value="">전체</option>
                {Object.entries(options).map(([key, value]) => (
                  <option key={key} value={key}>
                    {value}
                  </option>
                ))}
              </select>
            ) : (
              <input
                className={`${inputClass} w-[150px]`}
                type={type}
                name={name}
                defaultValue={values[index]}
                placeholder={type ? undefined : label}
                maxLength={maxLength}
                pattern={pattern}
              />
            )}
          </label>
        ),
      )}
      <button
        type="submit"
        className="flex items-center gap-2 rounded-lg bg-brand px-4 py-2 font-bold text-white"
      >
        <SearchIcon className="h-4 w-4" />
        검색
      </button>
      <button
        type="button"
        className={`${button} flex items-center gap-2`}
        onClick={() =>
          workspace.update({
            ...Object.fromEntries(fields.map(({ name }) => [name, ""])),
            status: "",
            id: "",
            page: "",
          })
        }
      >
        <RefreshIcon className="h-4 w-4" />
        초기화
      </button>
    </form>
  );
}

export function dateFilter(params: URLSearchParams) {
  const toInstant = (value: string | null, end: boolean) => {
    if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
    const timestamp = Date.parse(`${value}T00:00:00+09:00`);
    if (Number.isNaN(timestamp)) return undefined;
    return new Date(timestamp + (end ? 86_400_000 : 0)).toISOString();
  };
  return {
    from: toInstant(params.get("from"), false),
    until: toInstant(params.get("to"), true),
  };
}
