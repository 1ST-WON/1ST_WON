import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { z } from "zod";
import { brokerApi } from "@/shared/api/browser-auth";
import { requireData } from "@/shared/api/require-data";
import { formatKstDateTime } from "@/shared/lib/datetime";
import { PageHeader } from "@/shared/ui/PageHeader";
import { WorkspaceStatusTabs } from "@/shared/ui/WorkspacePanels";
import {
  accountsKey,
  onboardingAccount,
  onboardingAccounts,
  operationsKey,
  securityChoice,
  securityChoices,
  sepoliaChainId,
  type OnboardingAccount,
} from "../api";
import {
  IDENTITY_LABELS,
  VERIFICATION_LABELS,
  type IdentityStatus,
  type VerificationStatus,
} from "../types";
import { IdentityText, InfoRows, panel, th, VerificationText } from "./common";
import { Submission } from "./LiveSecurities";

const stages = {
  VERIFICATION_REQUIRED: "검증 필요",
  WALLET_REQUIRED: "지갑 매핑 필요",
  IDENTITY_REQUIRED: "신원 등록 필요",
  IDENTITY_COMPLETE: "신원 등록 완료",
};
const accountStatuses: Record<string, string> = {
  PENDING: "개설 대기",
  ACTIVE: "활성",
  SUSPENDED: "정지",
  CLOSED: "폐쇄",
};
const columns = [
  "증권계좌 ID",
  "투자자 ID",
  "계좌 상태",
  "검증",
  "지갑 주소",
  "신원 등록",
  "처리",
];
const verificationInput = z.object({
  outcome: z.enum(["VERIFIED", "REJECTED"]),
  expiresAt: z.union([z.literal(""), z.iso.date()]),
});
const addressInput = z
  .string()
  .trim()
  .regex(/^0x[0-9a-fA-F]{40}$/);
const uuid = z.uuid();

function Verification({ account }: { account: OnboardingAccount }) {
  const status = account.verificationStatus;
  return (
    <span className="flex flex-col gap-0.5">
      {status ? (
        Object.hasOwn(VERIFICATION_LABELS, status) ? (
          <VerificationText status={status as VerificationStatus} />
        ) : (
          status
        )
      ) : (
        "미검증"
      )}
      {account.expiresAt && (
        <span className="text-caption text-muted">
          {formatKstDateTime(account.expiresAt)} 만료
        </span>
      )}
    </span>
  );
}

function Identity({
  account,
  securityId,
}: {
  account: OnboardingAccount;
  securityId: string;
}) {
  const status = account.identityStatus;
  if (!securityId) return null;
  if (!status) return <span className="text-muted">미등록</span>;
  return Object.hasOwn(IDENTITY_LABELS, status) ? (
    <IdentityText status={status as IdentityStatus} />
  ) : (
    status
  );
}

function Actions({
  account,
  securityId,
  onChanged,
}: {
  account: OnboardingAccount;
  securityId: string;
  onChanged: () => void;
}) {
  const cache = useQueryClient();
  const refresh = async () => {
    onChanged();
    await Promise.all([
      cache.invalidateQueries({ queryKey: accountsKey }),
      cache.invalidateQueries({ queryKey: operationsKey }),
    ]);
  };
  const verificationId = account.verificationRecordId;
  return (
    <div className="flex flex-wrap gap-1.5">
      {account._links.verify && (
        <Submission
          compact
          label="검증"
          title="투자자 검증 결과를 기록할까요?"
          description="투자자 신원 검증 결과와 선택 만료일을 기록합니다."
          fields={[
            {
              name: "outcome",
              label: "검증 결과 (VERIFIED 또는 REJECTED)",
              defaultValue: "VERIFIED",
            },
            {
              name: "expiresAt",
              label: "만료일 (선택, YYYY-MM-DD, 한국 시간)",
            },
          ]}
          submit={async (values, key) => {
            const parsed = verificationInput.safeParse(values);
            if (!parsed.success)
              throw new Error("검증 결과와 만료일 형식을 확인해 주세요.");
            const date = parsed.data.expiresAt;
            const expiresAt = date
              ? new Date(`${date}T23:59:59.999+09:00`)
              : null;
            if (expiresAt && Number.isNaN(expiresAt.getTime()))
              throw new Error("만료일을 확인해 주세요.");
            return requireData(
              await brokerApi.POST("/api/v1/investors/{id}/verifications", {
                params: {
                  path: { id: account.investorId },
                  header: { "Idempotency-Key": key },
                },
                body: {
                  verificationType: "IDENTITY",
                  outcome: parsed.data.outcome,
                  expiresAt: expiresAt?.toISOString(),
                },
              }),
            );
          }}
          onSuccess={refresh}
        />
      )}
      {account._links.bindWallet && (
        <Submission
          compact
          label="지갑 매핑"
          title="지갑 주소를 매핑할까요?"
          description="이 계좌에 지정된 Sepolia 공개 지갑 주소를 입력합니다."
          fields={[{ name: "walletAddress", label: "공개 지갑 주소" }]}
          submit={async ({ walletAddress }, key) => {
            const parsed = addressInput.safeParse(walletAddress);
            if (!parsed.success)
              throw new Error("0x로 시작하는 공개 지갑 주소를 확인해 주세요.");
            return requireData(
              await brokerApi.POST("/api/v1/accounts/{id}/wallet-bindings", {
                params: {
                  path: { id: account.accountId },
                  header: { "Idempotency-Key": key },
                },
                body: { chainId: sepoliaChainId, walletAddress: parsed.data },
              }),
            );
          }}
          onSuccess={refresh}
        />
      )}
      {securityId && verificationId && account._links.registerIdentity && (
        <Submission
          compact
          label="신원 등록"
          title="종목 신원을 등록할까요?"
          description="선택한 종목에 이 계좌의 신원 등록을 요청합니다."
          fields={[]}
          submit={async (_, key) =>
            requireData(
              await brokerApi.POST(
                "/api/v1/securities/{id}/identity-registrations",
                {
                  params: {
                    path: { id: securityId },
                    header: { "Idempotency-Key": key },
                  },
                  body: {
                    accountId: account.accountId,
                    verificationRecordId: verificationId,
                  },
                },
              ),
            )
          }
          onSuccess={refresh}
        />
      )}
    </div>
  );
}

function AccountDetail({ id, securityId }: { id: string; securityId: string }) {
  const detail = useQuery(onboardingAccount(id, securityId));
  return (
    <section className={panel}>
      <h2 className="mb-3 text-title font-bold">증권계좌 상세</h2>
      {detail.isPending && <p role="status">계좌를 조회하는 중입니다.</p>}
      {detail.error && (
        <p role="alert" className="text-up">
          {detail.error.message}
        </p>
      )}
      {detail.data && (
        <InfoRows
          rows={[
            ["계좌 ID", detail.data.accountId],
            ["투자자 ID", detail.data.investorId],
            [
              "계좌 상태",
              accountStatuses[detail.data.accountStatus] ??
                detail.data.accountStatus,
            ],
            ["검증", <Verification account={detail.data} />],
            ["지갑 주소", detail.data.walletAddress],
            [
              "지갑 상태",
              detail.data.walletStatus === "ACTIVE"
                ? "활성"
                : detail.data.walletStatus,
            ],
            [
              "신원 등록",
              <Identity account={detail.data} securityId={securityId} />,
            ],
          ]}
        />
      )}
    </section>
  );
}

export function InvestorsWorkspace() {
  const [params, setParams] = useSearchParams();
  const [securityPage, setSecurityPage] = useState(0);
  const choices = useQuery(securityChoices(securityPage));
  const rawSecurity = params.get("id") ?? "";
  const securityId = uuid.safeParse(rawSecurity).success ? rawSecurity : "";
  const selected = useQuery({
    ...securityChoice(securityId),
    enabled: !!securityId,
  });
  const tabs = securityId
    ? stages
    : {
        VERIFICATION_REQUIRED: stages.VERIFICATION_REQUIRED,
        WALLET_REQUIRED: stages.WALLET_REQUIRED,
      };
  const rawStage = params.get("stage") ?? "";
  const stage = Object.hasOwn(tabs, rawStage)
    ? (rawStage as OnboardingAccount["stage"])
    : undefined;
  const rawPage = Number(params.get("page"));
  const page = Number.isSafeInteger(rawPage) && rawPage > 0 ? rawPage - 1 : 0;
  const accounts = useQuery(onboardingAccounts(securityId, stage, page));
  const accountId = params.get("account") ?? "";
  const options = choices.data?.items ?? [];
  const total = accounts.data?.totalCount ?? 0;

  function update(values: Record<string, string>) {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(values)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    setParams(next);
  }

  return (
    <>
      <PageHeader
        breadcrumbs={[
          { label: "홈", href: "/" },
          { label: "토큰·체인" },
          { label: "투자자 검증·지갑·신원" },
        ]}
        title="투자자 검증·지갑·신원"
        description="투자자 검증, 지갑 주소 매핑, 종목 신원 등록을 처리합니다."
      />
      <section
        aria-label="종목 선택"
        className="flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-white px-5 py-4 shadow-card"
      >
        <label htmlFor="onboarding-security" className="text-small font-bold">
          종목
        </label>
        <select
          id="onboarding-security"
          className="rounded-lg border border-line p-2 text-small"
          value={securityId}
          onChange={(event) =>
            update({ id: event.target.value, stage: "", page: "", account: "" })
          }
        >
          <option value="">종목 선택</option>
          {securityId &&
            !options.some((item) => item.securityId === securityId) && (
              <option value={securityId}>
                {selected.data?.name ?? securityId}
              </option>
            )}
          {options.map((item) => (
            <option key={item.securityId} value={item.securityId}>
              {item.securityCode} · {item.name}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="px-2 text-small disabled:opacity-40"
          disabled={securityPage === 0}
          onClick={() => setSecurityPage(securityPage - 1)}
        >
          이전 종목
        </button>
        <button
          type="button"
          className="px-2 text-small disabled:opacity-40"
          disabled={(securityPage + 1) * 20 >= (choices.data?.totalCount ?? 0)}
          onClick={() => setSecurityPage(securityPage + 1)}
        >
          다음 종목
        </button>
        {(choices.error || selected.error) && (
          <p role="alert" className="text-small text-up">
            {(choices.error ?? selected.error)?.message}
          </p>
        )}
      </section>
      <section
        aria-label="투자자 목록"
        className="rounded-2xl border border-line bg-white px-4 py-5 shadow-card"
      >
        <h2 className="flex items-baseline gap-3 px-3 text-title font-bold">
          투자자 목록
          <span className="text-small font-normal text-muted">
            총 {total}건
          </span>
        </h2>
        <div className="mt-3">
          <WorkspaceStatusTabs
            labels={tabs}
            value={stage ?? ""}
            onChange={(value) =>
              update({ stage: value, page: "", account: "" })
            }
          />
        </div>
        {accounts.isPending && (
          <p role="status" className="p-4">
            계좌를 조회하는 중입니다.
          </p>
        )}
        {accounts.error && (
          <p role="alert" className="p-4 text-up">
            {accounts.error.message}{" "}
            <button
              type="button"
              className="underline"
              onClick={() => void accounts.refetch()}
            >
              다시 조회
            </button>
          </p>
        )}
        {accounts.data && accounts.data.items.length === 0 && (
          <p className="p-10 text-center text-muted">
            조건에 맞는 계좌가 없습니다.
          </p>
        )}
        {!!accounts.data?.items.length && (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[980px] text-small">
              <thead>
                <tr className="bg-[#f1f4f9] text-muted">
                  {columns.map((column) => (
                    <th scope="col" key={column} className={`${th} text-left`}>
                      {column}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {accounts.data.items.map((item) => (
                  <tr
                    key={item.accountId}
                    className={`border-b border-line/70 last:border-0 ${accountId === item.accountId ? "bg-brand-soft" : ""}`}
                  >
                    <td className="px-3 py-3">
                      <button
                        type="button"
                        className="break-all text-left font-medium text-brand"
                        onClick={() => update({ account: item.accountId })}
                      >
                        {item.accountId}
                      </button>
                    </td>
                    <td className="break-all px-3 py-3">{item.investorId}</td>
                    <td className="px-3 py-3">
                      {accountStatuses[item.accountStatus] ??
                        item.accountStatus}
                    </td>
                    <td className="px-3 py-3">
                      <Verification account={item} />
                    </td>
                    <td className="break-all px-3 py-3">
                      {item.walletAddress ?? "미매핑"}
                    </td>
                    <td className="px-3 py-3">
                      <Identity account={item} securityId={securityId} />
                    </td>
                    <td className="px-3 py-3">
                      <Actions
                        key={securityId}
                        account={item}
                        securityId={securityId}
                        onChanged={() => {
                          if (page > 0 && stage) update({ page: "" });
                        }}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {accounts.data && (
          <nav
            aria-label="페이지 이동"
            className="flex items-center justify-center gap-3 pt-5 text-small"
          >
            <button
              type="button"
              className="disabled:opacity-40"
              disabled={page === 0}
              onClick={() => update({ page: String(page), account: "" })}
            >
              이전
            </button>
            <span>
              {page + 1} / {Math.max(1, Math.ceil(total / 15))}
            </span>
            <button
              type="button"
              className="disabled:opacity-40"
              disabled={(page + 1) * 15 >= total}
              onClick={() => update({ page: String(page + 2), account: "" })}
            >
              다음
            </button>
          </nav>
        )}
      </section>
      {uuid.safeParse(accountId).success && (
        <AccountDetail id={accountId} securityId={securityId} />
      )}
    </>
  );
}
