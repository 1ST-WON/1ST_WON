import { asyncView } from "@/shared/ui/asyncView";
import { read } from "@/shared/api/portal";
import Link from "@/shared/ui/Link";
import { LISTING_STATUS_LABELS } from "@/features/listing-support/types";
import {
  addressOf,
  mockHash,
  tokenAddressOf,
} from "@/features/token-issuance/chain";
import { formatKstDateTime } from "@/shared/lib/datetime";
import { PageHeader } from "@/shared/ui/PageHeader";
import { tradingStatus } from "@/features/listing-support/api-status";
import { createSecurityAction, registerChainAction } from "../actions";
import { type SecurityRow } from "../store";
import { FieldsDialog } from "./FieldsDialog";
import {
  InfoRows,
  RegistrationText,
  linkClass,
  panel,
  rowClass,
  th,
} from "./common";

type RawSearchParams = Record<string, string | string[] | undefined>;

const LIFECYCLE_LABELS: Record<string, string> = {
  PREPARING: "준비 중",
  READY_FOR_ISSUANCE: "발행 대기",
  ISSUING: "발행 중",
  ISSUED: "발행 완료",
  CLOSING: "종료 중",
  REDEEMING: "소각 중",
  EXTINGUISHED: "소멸",
  CANCELLED: "취소",
};

function Table({
  rows,
  selectedNo,
}: {
  rows: SecurityRow[];
  selectedNo?: string;
}) {
  return (
    <section
      aria-label="종목 목록"
      className="rounded-2xl border border-line bg-white px-4 py-5 shadow-card"
    >
      <h2 className="flex items-baseline gap-3 px-3 text-title font-bold">
        종목 목록
        <span className="text-small font-normal text-muted">
          총 {rows.length}건
        </span>
      </h2>
      {rows.length === 0 ? (
        <p className="py-20 text-center text-body text-muted">
          전자등록이 끝난 발행 대상 상품이 없습니다.
        </p>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[960px] text-small">
            <thead>
              <tr className="bg-[#f1f4f9] text-muted">
                <th scope="col" className={`${th} text-left`}>
                  상품번호
                </th>
                <th scope="col" className={`${th} text-left`}>
                  상품명
                </th>
                <th scope="col" className={`${th} text-left`}>
                  기업명
                </th>
                <th scope="col" className={`${th} text-left`}>
                  종목코드
                </th>
                <th scope="col" className={`${th} text-left`}>
                  생애주기
                </th>
                <th scope="col" className={`${th} text-left`}>
                  거래 상태
                </th>
                <th scope="col" className={`${th} text-left`}>
                  컨트랙트 등록
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const productNo = row.issue.issuance.productNo;
                const selected = productNo === selectedNo;
                return (
                  <tr key={productNo} className={rowClass(selected)}>
                    <td className="whitespace-nowrap px-3 py-3.5 tabular-nums">
                      <Link
                        href={`/chain-securities?id=${productNo}#detail`}
                        aria-current={selected ? "true" : undefined}
                        className={linkClass}
                      >
                        {productNo}
                      </Link>
                    </td>
                    <td className="px-3 py-3.5 font-bold">
                      {row.issue.application.project.title}
                    </td>
                    <td className="px-3 py-3.5">
                      {row.issue.application.company.name}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3.5 tabular-nums">
                      {row.record?.securityCode ?? "-"}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3.5">
                      {row.record
                        ? LIFECYCLE_LABELS[row.view.lifecycleStatus]
                        : "종목 미생성"}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3.5">
                      {
                        LISTING_STATUS_LABELS[
                          tradingStatus.fromApi(row.view.tradingStatus)
                        ]
                      }
                    </td>
                    <td className="px-3 py-3.5">
                      {row.registration ? (
                        <RegistrationText status={row.registration.status} />
                      ) : (
                        <span className="text-muted">미등록</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function Detail({ row }: { row: SecurityRow }) {
  const productNo = row.issue.issuance.productNo;
  const { record, registration } = row;
  const dev = import.meta.env.DEV;
  const token = tokenAddressOf(productNo);
  return (
    <section aria-label="종목 상세" className={panel}>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-baseline gap-3">
          <h2 className="text-title-lg font-bold">종목 상세</h2>
          <span className="text-small tabular-nums text-muted">
            {productNo} · {row.issue.application.project.title}
          </span>
        </div>
        <div className="flex gap-2">
          {!record && (
            <FieldsDialog
              primary
              label="종목 생성"
              title="업무 종목을 만들까요?"
              description="승인된 공모의 업무 종목을 만듭니다. 종목당 한 번만 만들 수 있고, 공급량은 0으로 시작합니다."
              fields={[
                {
                  name: "securityCode",
                  label: "종목코드",
                  placeholder: "예: STO000122",
                  hint: "영문 대문자와 숫자 3~20자",
                },
                {
                  name: "name",
                  label: "종목명",
                  defaultValue: row.issue.application.project.title,
                },
              ]}
              confirm="종목 생성"
              run={createSecurityAction.bind(null, productNo)}
              demoValues={
                dev
                  ? {
                      securityCode: `STO${productNo.slice(-4)}${productNo.length}`,
                    }
                  : undefined
              }
            />
          )}
          <FieldsDialog
            primary={!!record && registration?.status !== "VERIFIED"}
            label="Owner 배포 결과 등록"
            title="Owner 배포 결과를 등록할까요?"
            description="Owner가 직접 배포·설정한 컨트랙트의 주소와 거래 해시를 등록합니다. Owner 개인키는 서버로 보내지 않습니다."
            fields={[
              { name: "factorySalt", label: "factorySalt" },
              {
                name: "tokenAddress",
                label: "토큰 주소",
                placeholder: "0x… (40자리)",
              },
              {
                name: "contractAddresses",
                label: "컨트랙트 주소",
                multiline: true,
                placeholder: "쉼표 또는 줄바꿈으로 구분",
                hint: "신원 레지스트리·규정 컨트랙트 등",
              },
              {
                name: "creationTxHash",
                label: "생성 거래 해시",
                placeholder: "0x… (64자리)",
              },
              {
                name: "setupTxHashes",
                label: "설정 거래 해시",
                multiline: true,
                placeholder: "쉼표 또는 줄바꿈으로 구분",
              },
            ]}
            confirm="등록"
            disabled={!record || registration?.status === "VERIFIED"}
            hint={
              !record
                ? "먼저 종목을 만들어 주세요."
                : "이미 등록된 컨트랙트입니다."
            }
            run={registerChainAction.bind(null, productNo)}
            demoValues={
              dev
                ? {
                    factorySalt: mockHash(`salt:${productNo}`, 64),
                    tokenAddress: token,
                    contractAddresses: `${addressOf(`identity-registry:${productNo}`)}\n${addressOf(`compliance:${productNo}`)}`,
                    creationTxHash: mockHash(`create:${productNo}`, 64),
                    setupTxHashes: mockHash(`setup1:${productNo}`, 64),
                  }
                : undefined
            }
          />
        </div>
      </header>

      <div className="mt-5 grid items-start gap-4 xl:grid-cols-2">
        <div>
          <h3 className="mb-2 text-lead font-bold">종목 정보</h3>
          <InfoRows
            rows={[
              ["상품", `${productNo} · ${row.issue.application.project.title}`],
              ["종목코드", record?.securityCode ?? "-"],
              ["종목명", record?.name ?? "-"],
              [
                "생애주기",
                record
                  ? LIFECYCLE_LABELS[row.view.lifecycleStatus]
                  : "종목 미생성",
              ],
              [
                "거래 상태",
                LISTING_STATUS_LABELS[
                  tradingStatus.fromApi(row.view.tradingStatus)
                ],
              ],
              [
                "생성",
                record
                  ? `${formatKstDateTime(record.createdAt)} · ${record.createdBy}`
                  : "-",
              ],
            ]}
          />
        </div>
        <div>
          <h3 className="mb-2 text-lead font-bold">컨트랙트 등록</h3>
          {registration ? (
            <>
              <InfoRows
                rows={[
                  [
                    "확인 상태",
                    <RegistrationText key="s" status={registration.status} />,
                  ],
                  ["토큰 주소", registration.tokenAddress],
                  ["컨트랙트 주소", registration.contractAddresses.join("\n")],
                  ["factorySalt", registration.factorySalt],
                  ["생성 거래", registration.creationTxHash],
                  ["설정 거래", registration.setupTxHashes.join("\n") || "-"],
                  ["확인 블록", registration.verifiedBlockHash ?? "-"],
                  [
                    "등록",
                    `${formatKstDateTime(registration.registeredAt)} · ${registration.registeredBy}`,
                  ],
                  [
                    "작업",
                    <Link
                      key="o"
                      href={`/chain-operations?op=${registration.operationId}#detail`}
                      className="text-accent underline"
                    >
                      {registration.operationId}
                    </Link>,
                  ],
                ]}
              />
              {registration.status === "FAILED" && (
                <p
                  role="alert"
                  className="mt-3 rounded-xl bg-[#fdecee] px-4 py-2.5 text-small font-medium text-up"
                >
                  컨트랙트 검증에 실패했습니다({registration.failureCode}). 토큰
                  주소와 거래 해시를 확인해 다시 등록해 주세요.
                </p>
              )}
            </>
          ) : (
            <p className="rounded-xl bg-[#f4f6fa] px-4 py-10 text-center text-small text-muted">
              Owner 배포 결과를 등록하면 컨트랙트 확인 결과가 표시됩니다.
            </p>
          )}
        </div>
      </div>
      <p className="mt-4 text-caption text-muted">
        주소와 해시는 시연용 값이며 실제 Sepolia 값이 아닙니다.
      </p>
    </section>
  );
}

export const SecuritiesWorkspace = asyncView(
  async function SecuritiesWorkspace({
    searchParams,
  }: {
    searchParams: Promise<RawSearchParams>;
  }) {
    const raw = await searchParams;
    const id = Array.isArray(raw.id) ? raw.id[0] : raw.id;
    const rows = await read<typeof import("../store").listSecurities>(
      "features/chain-admin/store/listSecurities",
    );
    const detail =
      (id
        ? await read<typeof import("../store").getSecurity>(
            "features/chain-admin/store/getSecurity",
            id,
          )
        : null) ??
      rows[0] ??
      null;
    return (
      <>
        <PageHeader
          breadcrumbs={[
            { label: "홈", href: "/" },
            { label: "토큰·체인" },
            { label: "종목·컨트랙트 등록" },
          ]}
          title="종목·컨트랙트 등록"
          description="업무 종목을 만들고 Owner가 배포한 컨트랙트를 등록합니다."
        />
        <Table rows={rows} selectedNo={detail?.issue.issuance.productNo} />
        <div id="detail" aria-hidden className="-mt-5 h-0 scroll-mt-20" />
        {detail ? (
          <Detail row={detail} />
        ) : (
          <section className="flex min-h-[200px] items-center justify-center rounded-2xl border border-line bg-white text-body text-muted shadow-card">
            목록에서 상품을 선택하면 상세가 표시됩니다.
          </section>
        )}
      </>
    );
  },
);

export function ChainWorkspaceSkeleton() {
  return (
    <>
      <div className="h-[100px] animate-pulse rounded-2xl bg-white/60" />
      <div className="h-[260px] animate-pulse rounded-2xl border border-line bg-white shadow-card" />
      <div className="h-[420px] animate-pulse rounded-2xl border border-line bg-white shadow-card" />
    </>
  );
}
