import { asyncView } from "@/shared/ui/asyncView";
import { read } from "@/shared/api/portal";
import Link from "@/shared/ui/Link";
import { formatKstDate } from "@/shared/lib/datetime";
import { PageHeader } from "@/shared/ui/PageHeader";
import { shorten } from "@/features/token-issuance/chain";
import {
  bindWalletAction,
  registerIdentityAction,
  verifyInvestorAction,
} from "../actions";
import { demoWalletOf } from "../store";
import { ChainWorkspaceSkeleton } from "./SecuritiesWorkspace";
import { FieldsDialog } from "./FieldsDialog";
import { IdentityText, VerificationText, panel, th } from "./common";
import { RegistrationText } from "./common";

type RawSearchParams = Record<string, string | string[] | undefined>;
const PAGE_SIZE = 15;

function single(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export const InvestorsWorkspace = asyncView(async function InvestorsWorkspace({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const raw = await searchParams;
  const products = await read<typeof import("../store").listSecurities>(
    "features/chain-admin/store/listSecurities",
  );
  const selected =
    (single(raw.id)
      ? await read<typeof import("../store").getSecurity>(
          "features/chain-admin/store/getSecurity",
          single(raw.id) ?? "",
        )
      : null) ??
    products[0] ??
    null;
  const page = Math.max(1, Number.parseInt(single(raw.page) ?? "1", 10) || 1);
  const dev = import.meta.env.DEV;

  const header = (
    <PageHeader
      breadcrumbs={[
        { label: "홈", href: "/" },
        { label: "토큰·체인" },
        { label: "투자자 검증·지갑·신원" },
      ]}
      title="투자자 검증·지갑·신원"
      description="투자자 검증, 데모 지갑 주소 매핑, 종목 신원 등록을 처리합니다."
    />
  );
  if (!selected) {
    return (
      <>
        {header}
        <section className="flex min-h-[200px] items-center justify-center rounded-2xl border border-line bg-white text-body text-muted shadow-card">
          전자등록이 끝난 발행 대상 상품이 없습니다.
        </section>
      </>
    );
  }

  const productNo = selected.issue.issuance.productNo;
  const investors = await read<typeof import("../store").listInvestors>(
    "features/chain-admin/store/listInvestors",
    productNo,
  );
  const pageCount = Math.max(1, Math.ceil(investors.length / PAGE_SIZE));
  const current = Math.min(page, pageCount);
  const rows = investors.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  const ready = selected.registration?.status === "VERIFIED";
  const registered = investors.filter(
    (item) => item.identity?.status === "REGISTERED",
  ).length;
  const verified = investors.filter(
    (item) => item.verification?.status === "VERIFIED",
  ).length;
  const bound = investors.filter(
    (item) => item.wallet?.status === "ACTIVE",
  ).length;

  return (
    <>
      {header}
      <section
        aria-label="종목 선택"
        className="flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-white px-5 py-4 shadow-card"
      >
        <span className="text-small font-bold">종목</span>
        {products.map((item) => {
          const no = item.issue.issuance.productNo;
          return (
            <Link
              key={no}
              href={`/investor-onboarding?id=${no}`}
              aria-current={no === productNo ? "true" : undefined}
              className={`rounded-lg border px-3 py-1.5 text-small ${no === productNo ? "border-accent bg-brand-soft font-bold text-accent" : "border-line text-foreground/80 hover:border-accent"}`}
            >
              {no} · {item.issue.application.project.title}
            </Link>
          );
        })}
      </section>

      <section aria-label="투자자 목록" className={panel}>
        <header className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-baseline gap-3 text-title font-bold">
            투자자 목록
            <span className="text-small font-normal text-muted">
              총 {investors.length}명 · 검증 {verified} · 지갑 {bound} · 신원
              등록 {registered}
            </span>
          </h2>
          <span className="flex items-center gap-2 text-small text-muted">
            컨트랙트 등록
            {selected.registration ? (
              <RegistrationText status={selected.registration.status} />
            ) : (
              <span>미등록</span>
            )}
          </span>
        </header>
        {!ready && (
          <p className="mt-3 rounded-xl bg-[#fff6e0] px-4 py-2.5 text-small text-foreground/85">
            컨트랙트 등록이 확인되지 않아 신원 등록은 할 수 없습니다. 검증과
            지갑 매핑은 미리 처리할 수 있습니다.
          </p>
        )}
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[980px] text-small">
            <thead>
              <tr className="bg-[#f1f4f9] text-muted">
                <th scope="col" className={`${th} text-left`}>
                  계좌번호
                </th>
                <th scope="col" className={`${th} text-left`}>
                  투자자
                </th>
                <th scope="col" className={`${th} text-left`}>
                  투자자 검증
                </th>
                <th scope="col" className={`${th} text-left`}>
                  지갑 주소
                </th>
                <th scope="col" className={`${th} text-left`}>
                  신원 등록
                </th>
                <th scope="col" className={`${th} text-left`}>
                  처리
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((item) => (
                <tr
                  key={item.accountNo}
                  className="border-b border-line/70 last:border-0"
                >
                  <td className="whitespace-nowrap px-3 py-3 tabular-nums">
                    {item.accountNo}
                  </td>
                  <td className="px-3 py-3">{item.investorName}</td>
                  <td className="px-3 py-3">
                    {item.verification ? (
                      <span className="flex flex-col gap-0.5">
                        <VerificationText status={item.verification.status} />
                        {item.verification.expiresAt && (
                          <span className="text-caption text-muted">
                            ~{formatKstDate(item.verification.expiresAt)}
                          </span>
                        )}
                      </span>
                    ) : (
                      <span className="text-muted">미검증</span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 tabular-nums">
                    {item.wallet?.status === "ACTIVE" ? (
                      shorten(item.wallet.walletAddress)
                    ) : (
                      <span className="text-muted">미매핑</span>
                    )}
                  </td>
                  <td className="px-3 py-3">
                    {item.identity ? (
                      <IdentityText status={item.identity.status} />
                    ) : (
                      <span className="text-muted">미등록</span>
                    )}
                  </td>
                  <td className="px-3 py-3">
                    <span className="flex flex-wrap gap-1.5">
                      <FieldsDialog
                        compact
                        label="검증"
                        title="투자자 검증 결과를 기록할까요?"
                        description="모의 검증입니다(실제 KYC 아님). 거절하면 이 투자자는 발행 수신자 적격성에서 빠집니다."
                        fields={[
                          {
                            name: "outcome",
                            label: "검증 결과",
                            defaultValue: "VERIFIED",
                            hint: "VERIFIED 또는 REJECTED",
                          },
                          {
                            name: "verificationType",
                            label: "검증 구분",
                            defaultValue: "모의 투자자 검증",
                          },
                          {
                            name: "expiresAt",
                            label: "만료일(선택)",
                            placeholder: "예: 2027-12-31",
                          },
                        ]}
                        confirm="기록"
                        run={verifyInvestorAction.bind(
                          null,
                          productNo,
                          item.accountNo,
                        )}
                      />
                      <FieldsDialog
                        compact
                        label="지갑 매핑"
                        title="데모 지갑 주소를 매핑할까요?"
                        description="키 소재는 저장하지 않고 주소만 연결합니다. 서버가 이 계좌용으로 준비한 데모 주소만 받습니다."
                        fields={[
                          {
                            name: "walletAddress",
                            label: "지갑 주소",
                            placeholder: "0x… (40자리)",
                          },
                        ]}
                        confirm="매핑"
                        run={bindWalletAction.bind(
                          null,
                          productNo,
                          item.accountNo,
                        )}
                        demoValues={
                          dev
                            ? { walletAddress: demoWalletOf(item.accountNo) }
                            : undefined
                        }
                      />
                      <FieldsDialog
                        compact
                        label="신원 등록"
                        title="종목 신원을 등록할까요?"
                        description="검증이 끝나고 지갑이 매핑된 투자자의 주소를 이 종목의 신원 레지스트리에 등록합니다."
                        fields={[]}
                        confirm="신원 등록"
                        disabled={
                          !ready || item.identity?.status === "REGISTERED"
                        }
                        hint={
                          !ready
                            ? "컨트랙트 등록이 확인된 종목만 가능합니다."
                            : "이미 등록되었습니다."
                        }
                        run={registerIdentityAction.bind(
                          null,
                          productNo,
                          item.accountNo,
                        )}
                      />
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <nav
          aria-label="페이지 이동"
          className="flex items-center justify-center gap-1 pt-5"
        >
          {Array.from({ length: pageCount }, (_, index) => index + 1).map(
            (no) => (
              <Link
                key={no}
                href={`/investor-onboarding?id=${productNo}&page=${no}`}
                aria-current={no === current ? "page" : undefined}
                className={`flex h-9 min-w-9 items-center justify-center rounded-lg px-2 text-body tabular-nums ${no === current ? "bg-accent font-bold text-white" : "text-foreground/80 hover:bg-brand-soft"}`}
              >
                {no}
              </Link>
            ),
          )}
        </nav>
      </section>
    </>
  );
});

export { ChainWorkspaceSkeleton };
