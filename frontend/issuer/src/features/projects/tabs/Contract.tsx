import { useState, type ChangeEvent } from "react";
import { useForm } from "react-hook-form";
import { useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import {
  isSameIssuerSession,
  type IssuerSessionContext,
} from "@/shared/api/sessionGuard";
import { formatQuantity, formatWon, isWithinUint256 } from "@/shared/lib/money";
import { zodResolver } from "@/shared/lib/zodResolver";
import {
  fetchContract,
  fetchProject,
  useContract,
  useOffering,
  useReviews,
} from "../api";
import {
  BUSINESS_RULE,
  KEY_REUSED,
  VERSION_CONFLICT,
  errorCode,
  useAcceptContract,
  useApplyIssuance,
  useRejectContract,
} from "../actions";
import {
  Badge,
  Callout,
  Card,
  Empty,
  ErrorNote,
  Kv,
  Loaded,
} from "../components/ui";
import { CONTRACT_STATUS, dateTime, statusLabel } from "../labels";
import { useSettle } from "../settle";
import type { TabProps } from "./types";

// 서버(IssuanceApplicationRequest)와 같은 형식이다. 수량은 2^256-1, 단가는 NUMERIC(19,0)까지.
const QUANTITY = /^[1-9][0-9]{0,77}$/;
const UNIT_PRICE = /^[1-9][0-9]{0,18}$/;
const MAX_REASON = 500;

const applySchema = z.object({
  desiredQuantity: z
    .string()
    .regex(QUANTITY, "희망 수량은 1좌 이상의 정수로 입력해 주세요.")
    .refine(isWithinUint256, "희망 수량이 너무 커요."),
  desiredUnitPrice: z
    .string()
    .regex(
      UNIT_PRICE,
      "희망 단가는 1원 이상, 19자리 이하 정수로 입력해 주세요.",
    ),
});
type ApplyValues = z.infer<typeof applySchema>;

export default function ContractTab({ projectId, project }: TabProps) {
  if (project.offeringId) return <Concluded offeringId={project.offeringId} />;
  if (project.issuanceApplicationId)
    return <ContractStage projectId={projectId} />;
  if (project.status === "APPROVED") return <ApplyForm projectId={projectId} />;
  return (
    <Card>
      <Empty title="아직 발행 신청 단계가 아니에요">
        사업 심사가 승인되면 발행을 신청할 수 있어요.
      </Empty>
    </Card>
  );
}

function Concluded({ offeringId }: { offeringId: string }) {
  const offering = useOffering(offeringId);
  return (
    <Loaded query={offering}>
      {(data) => (
        <Card title="발행 신청·계약" badge={<Badge tone="ok">계약 체결</Badge>}>
          <Callout tone="ok">투자계약이 체결되고 공모가 준비되었어요.</Callout>
          {data && (
            <Kv
              rows={[
                ["좌당 발행가", formatWon(data.unitPrice)],
                ["모집 좌수", formatQuantity(data.targetQuantity)],
                [
                  "청약 기간",
                  `${dateTime(data.opensAt)} ~ ${dateTime(data.closesAt)}`,
                ],
              ]}
            />
          )}
        </Card>
      )}
    </Loaded>
  );
}

function ApplyForm({ projectId }: { projectId: string }) {
  const reviews = useReviews(projectId);
  const previous = useContract(projectId, true);
  const apply = useApplyIssuance(projectId);
  const client = useQueryClient();
  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<ApplyValues>({
    resolver: zodResolver(applySchema),
    defaultValues: { desiredQuantity: "", desiredUnitPrice: "" },
  });
  const latest = reviews.data?.items[0];
  const reviewId = latest?.status === "APPROVED" ? latest.reviewId : null;
  const blocked = errorCode(apply.error) === BUSINESS_RULE;

  const submit = handleSubmit((values) => {
    if (!reviewId) return;
    apply.mutate(
      { reviewId, ...values },
      {
        onError: (error, _input, started) => {
          if (!isSameIssuerSession(started)) return;
          if (errorCode(error) === BUSINESS_RULE)
            void client.invalidateQueries({ queryKey: ["project", projectId] });
        },
      },
    );
  });

  const digitsOnly = (name: keyof ApplyValues) => {
    const field = register(name);
    return {
      ...field,
      onChange: (e: ChangeEvent<HTMLInputElement>) => {
        e.target.value = e.target.value.replace(/\D/g, "");
        return field.onChange(e);
      },
    };
  };
  const input = (name: keyof ApplyValues, label: string, suffix: string) => (
    <div className="pg-field">
      <label htmlFor={name}>{label}</label>
      <div className="pg-suffix">
        <input
          id={name}
          className="pg-input"
          autoComplete="off"
          inputMode="numeric"
          aria-invalid={errors[name] ? true : undefined}
          {...digitsOnly(name)}
        />
        <span>{suffix}</span>
      </div>
      {errors[name] && (
        <div role="alert" className="pg-err">
          {errors[name].message}
        </div>
      )}
    </div>
  );

  return (
    <Card title="발행 신청">
      {previous.data?.status === "REJECTED" && (
        <Callout>
          이전 계약을 거절했어요. 다시 신청하면 증권사가 새 계약 조건을
          등록해요.
        </Callout>
      )}
      <p className="pg-muted">
        심사에서 승인된 사업의 증권 발행을 신청해요. 희망 수량과 단가는 증권사
        검토 뒤 계약 조건에서 확정돼요.
      </p>
      <form onSubmit={submit} noValidate>
        <div className="pg-form-grid">
          {input("desiredQuantity", "희망 발행 수량", "좌")}
          {input("desiredUnitPrice", "희망 좌당 단가", "원")}
        </div>
        <p className="pg-hint">
          {formatQuantity(watch("desiredQuantity") || null)} ×{" "}
          {formatWon(watch("desiredUnitPrice") || null)}
        </p>
        {!reviewId && (
          <Callout tone="warn">승인된 심사 결과를 확인하고 있어요.</Callout>
        )}
        {blocked && (
          <Callout tone="warn">
            신청할 수 없는 상태예요. 최신 상태를 불러왔어요.
          </Callout>
        )}
        {apply.isError && !blocked && <ErrorNote error={apply.error} />}
        <div className="pg-right">
          <button
            className="pg-btn primary"
            type="submit"
            disabled={!reviewId || apply.isPending}
          >
            {apply.isPending ? "신청 중…" : "발행 신청"}
          </button>
        </div>
      </form>
    </Card>
  );
}

type Contract = NonNullable<ReturnType<typeof useContract>["data"]>;
type SentKind = "accept" | "reject";
// 접수한 계약을 그대로 들고 있어, 기다리는 동안 다시 받기가 실패하거나 잠시 404여도 카드를 바꾸지 않는다.
type Sent = { kind: SentKind; contract: Contract };
type Notice = "changed" | "in-flight" | null;

function ContractStage({ projectId }: { projectId: string }) {
  const contract = useContract(projectId, true);
  const client = useQueryClient();
  const settle = useSettle();
  const [sent, setSent] = useState<Sent | null>(null);
  const awaiting = sent !== null && (settle.waiting || settle.gaveUp);
  const recheck = () =>
    void Promise.all([
      contract.refetch(),
      client.refetchQueries({ queryKey: ["project", projectId], exact: true }),
    ]);

  // 동의는 같은 계약 ID·버전이 ACCEPTED로 보일 때만 끝낸다.
  const watchAccept = (target: Contract) => {
    let latest: Contract | null = null;
    settle.start(
      async () => {
        latest = await fetchContract(projectId);
        return (
          latest?.contractId === target.contractId &&
          latest.version === target.version &&
          latest.status === "ACCEPTED"
        );
      },
      () => client.setQueryData(["contract", projectId], latest),
    );
  };
  // 거절은 Broker가 발행 신청 취소까지 알려 와 사업의 신청 ID가 비워져야 재신청할 수 있어 그때 끝낸다.
  const watchReject = () =>
    settle.start(
      async () =>
        (await fetchProject(projectId)).issuanceApplicationId === null,
      () =>
        void Promise.all([
          client.invalidateQueries({ queryKey: ["project", projectId] }),
          client.invalidateQueries({ queryKey: ["contract", projectId] }),
        ]),
    );
  const watch = (next: Sent) =>
    next.kind === "accept" ? watchAccept(next.contract) : watchReject();

  if (awaiting)
    return (
      <ContractCard
        contract={sent.contract}
        sent={sent}
        settle={settle}
        onRecheck={() => watch(sent)}
        onSent={() => undefined}
        refetch={recheck}
      />
    );
  return (
    <Loaded query={contract} keepData={sent !== null}>
      {(data) =>
        data ? (
          <ContractCard
            contract={data}
            sent={null}
            settle={settle}
            onRecheck={recheck}
            onSent={(kind) => {
              const next = { kind, contract: data };
              setSent(next);
              watch(next);
            }}
            refetch={recheck}
          />
        ) : (
          <Card title="발행 신청" badge={<Badge tone="blue">접수됨</Badge>}>
            <Callout>
              발행 신청을 접수했어요. 증권사가 검토한 뒤 계약 조건을 등록하면
              이곳에 보여요.{" "}
              <button className="pg-btn" type="button" onClick={recheck}>
                다시 확인
              </button>
            </Callout>
          </Card>
        )
      }
    </Loaded>
  );
}

function ContractCard({
  contract,
  sent,
  settle,
  onSent,
  onRecheck,
  refetch,
}: {
  contract: Contract;
  sent: Sent | null;
  settle: ReturnType<typeof useSettle>;
  onSent: (kind: SentKind) => void;
  onRecheck: () => void;
  refetch: () => void;
}) {
  const accept = useAcceptContract();
  const reject = useRejectContract();
  const [confirmedVersion, setConfirmedVersion] = useState<number | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [reason, setReason] = useState("");

  const proposed = contract.status === "PROPOSED";
  const awaiting = sent !== null;
  const hasTerms = contract.terms !== null;
  const confirmed = confirmedVersion === contract.version;
  const blankReason = reason.length > 0 && reason.trim().length === 0;
  const pending = accept.isPending || reject.isPending;
  const status = awaiting
    ? { label: "접수됨", tone: "blue" as const }
    : statusLabel(CONTRACT_STATUS, contract.status);

  const callbacks = (kind: SentKind) => ({
    onSuccess: (
      _data: unknown,
      _input: unknown,
      started: IssuerSessionContext | undefined,
    ) => {
      if (!isSameIssuerSession(started)) return;
      setNotice(null);
      onSent(kind);
    },
    onError: (
      error: unknown,
      _input: unknown,
      started: IssuerSessionContext | undefined,
    ) => {
      if (!isSameIssuerSession(started)) return;
      const code = errorCode(error);
      if (code === VERSION_CONFLICT) {
        setNotice("changed");
        setConfirmedVersion(null);
        refetch();
      } else if (code === KEY_REUSED) {
        setNotice("in-flight");
        refetch();
      }
    },
  });

  const sendAccept = () =>
    accept.mutate(
      { contractId: contract.contractId, version: contract.version },
      callbacks("accept"),
    );
  const sendReject = () =>
    reject.mutate(
      {
        contractId: contract.contractId,
        version: contract.version,
        reason: reason.length ? reason : undefined,
      },
      callbacks("reject"),
    );

  const failed = [accept, reject].find(
    (action) =>
      action.isError &&
      errorCode(action.error) !== VERSION_CONFLICT &&
      errorCode(action.error) !== KEY_REUSED,
  );

  return (
    <Card
      title="투자계약"
      badge={<Badge tone={status.tone}>{status.label}</Badge>}
    >
      <Kv
        rows={[
          ["계약 버전", `${contract.version}`],
          ["동의 일시", dateTime(contract.acceptedAt)],
        ]}
      />
      {hasTerms ? (
        <div className="pg-callout" style={{ whiteSpace: "pre-wrap" }}>
          {contract.terms}
        </div>
      ) : (
        <Callout tone="warn">
          증권사가 계약 조건을 등록하면 동의할 수 있어요.
        </Callout>
      )}
      {notice === "changed" && (
        <Callout tone="warn">
          계약 조건이 바뀌었어요. 최신 조건을 다시 확인해 주세요.
        </Callout>
      )}
      {notice === "in-flight" && (
        <Callout tone="warn">
          이미 처리 중인 요청이에요. 최신 상태를 불러왔어요.
        </Callout>
      )}
      {awaiting && sent && (
        <Callout>
          {sent.kind === "accept" ? "계약 동의를" : "계약 거절을"} 접수했어요.{" "}
          {settle.waiting
            ? "증권사 반영을 확인하고 있어요."
            : "아직 반영을 확인하지 못했어요. 잠시 뒤 다시 확인해 주세요."}
          {settle.gaveUp && (
            <>
              {" "}
              <button className="pg-btn" type="button" onClick={onRecheck}>
                다시 확인
              </button>
            </>
          )}
        </Callout>
      )}
      {contract.status === "ACCEPTED" && (
        <Callout tone="ok">
          계약 동의가 반영됐어요. 증권사가 공모를 준비하면 공모·청약 탭에서
          확인할 수 있어요.
        </Callout>
      )}
      {contract.status === "REJECTED" && !awaiting && (
        <Callout>
          계약 거절이 반영됐어요. 발행 신청 취소가 반영되면 다시 신청할 수
          있어요.{" "}
          <button className="pg-btn" type="button" onClick={onRecheck}>
            다시 확인
          </button>
        </Callout>
      )}
      {proposed && !awaiting && (
        <>
          <label className="pg-check">
            <input
              type="checkbox"
              disabled={!hasTerms}
              checked={confirmed}
              onChange={(e) =>
                setConfirmedVersion(e.target.checked ? contract.version : null)
              }
            />
            <span>위 계약 조건(버전 {contract.version})을 확인했어요.</span>
          </label>
          <div className="pg-right">
            <button
              className="pg-btn primary"
              type="button"
              disabled={!hasTerms || !confirmed || pending}
              onClick={sendAccept}
            >
              {accept.isPending ? "처리 중…" : "계약에 동의"}
            </button>
          </div>
          <div className="pg-field full">
            <label htmlFor="rejectReason">거절 사유 (선택)</label>
            <textarea
              id="rejectReason"
              className="pg-input"
              maxLength={MAX_REASON}
              value={reason}
              aria-invalid={blankReason ? true : undefined}
              onChange={(e) => setReason(e.target.value)}
            />
            <div className="pg-hint">
              개인정보를 쓰지 마세요. 입력한 내용은 증권사에 그대로 전달돼요. ·{" "}
              {reason.length}/{MAX_REASON}자
            </div>
            {blankReason && (
              <div role="alert" className="pg-err">
                공백만 입력할 수 없어요.
              </div>
            )}
          </div>
          <div className="pg-right">
            <button
              className="pg-btn"
              type="button"
              disabled={blankReason || pending}
              onClick={sendReject}
            >
              {reject.isPending ? "처리 중…" : "계약 거절"}
            </button>
          </div>
        </>
      )}
      {failed && <ErrorNote error={failed.error} />}
    </Card>
  );
}
