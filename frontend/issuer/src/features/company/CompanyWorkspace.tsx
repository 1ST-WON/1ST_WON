import { useContext } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@/shared/lib/zodResolver";
import { issuerApi } from "@/shared/api/browser-auth";
import {
  CompanyContext,
  useCompanyNotFound,
  type Company,
} from "@/features/company/hooks/useCompany";
import {
  isSameIssuerSession,
  rememberIssuerSession,
} from "@/shared/api/sessionGuard";
import { unwrap, useIdempotencyKey } from "@/features/projects/api";
import { CompanyDocuments } from "./CompanyDocuments";
import {
  useRegistrationStatus,
  useRetryRegistration,
} from "./hooks/useRegistration";
import { Card, ErrorNote } from "@/features/projects/components/ui";

const PERSON_NAME_MAX = 50;
const registration = z.object({
  name: z.string().trim().min(1, "기업명을 입력해 주세요.").max(100),
  businessNumber: z
    .string()
    .regex(/^\d{10}$/, "사업자등록번호 10자리를 입력해 주세요."),
  representativeName: z
    .string()
    .trim()
    .min(1, "대표자 이름을 입력해 주세요.")
    .max(PERSON_NAME_MAX, "대표자 이름은 50자까지 입력할 수 있어요."),
  managerName: z
    .string()
    .trim()
    .min(1, "담당자 이름을 입력해 주세요.")
    .max(PERSON_NAME_MAX, "담당자 이름은 50자까지 입력할 수 있어요."),
  managerPhone: z
    .string()
    .regex(
      /^[0-9-]{9,13}$/,
      "연락처는 숫자와 하이픈으로 9~13자 입력해 주세요.",
    ),
});

export function CompanyWorkspace() {
  const { companies, selected, select, staleNotice } =
    useContext(CompanyContext);
  const navigate = useNavigate();
  return (
    <>
      <div className="pg-title">
        <h1>소속 기업</h1>
      </div>
      {staleNotice && (
        <p role="alert">
          선택했던 기업에 더 이상 접근할 수 없어요. 기업을 다시 선택해 주세요.
        </p>
      )}
      <div className="pg-row">
        {companies.map((company) => (
          <button
            className="pg-btn"
            key={company.companyId}
            onClick={() => {
              select(company.companyId);
              navigate("/");
            }}
          >
            {company.name} 선택
          </button>
        ))}
      </div>
      {selected && (
        <Card title={selected.name + " 승인 상태"}>
          <CompanyStatus key={selected.companyId} company={selected} />
        </Card>
      )}
      <Card title="기업 등록">
        <CompanyRegisterForm onRegistered={() => navigate("/")} />
      </Card>
    </>
  );
}

// 등록한 기업을 고른 상태로 만든다. 새 기업은 승인 대기라 홈으로 보내면 승인 대기 게이트가 열린다.
export function CompanyRegisterForm({
  onRegistered,
}: {
  onRegistered?: () => void;
}) {
  const { select } = useContext(CompanyContext);
  const client = useQueryClient();
  const key = useIdempotencyKey();
  const form = useForm({ resolver: zodResolver(registration) });
  const register = useMutation({
    mutationFn: (body: z.infer<typeof registration>) =>
      unwrap(
        issuerApi.POST("/api/v1/companies", {
          body,
          params: { header: { "Idempotency-Key": key.current() } },
        }),
      ),
    onMutate: rememberIssuerSession,
    onSuccess: async (data, _body, started) => {
      key.renew();
      if (!isSameIssuerSession(started)) return;
      await client.invalidateQueries({ queryKey: ["companies"] });
      if (!isSameIssuerSession(started)) return;
      select(data.companyId);
      form.reset();
      onRegistered?.();
    },
  });
  return (
    <form onSubmit={form.handleSubmit((values) => register.mutate(values))}>
      <div className="pg-form-grid">
        <label className="pg-field">
          기업명
          <input
            className="pg-input"
            required
            maxLength={100}
            {...form.register("name")}
          />
        </label>
        <label className="pg-field">
          사업자등록번호
          <input
            className="pg-input"
            required
            pattern="[0-9]{10}"
            placeholder="숫자 10자리"
            {...form.register("businessNumber")}
          />
        </label>
        <label className="pg-field">
          대표자 이름
          <input
            className="pg-input"
            required
            maxLength={PERSON_NAME_MAX}
            {...form.register("representativeName")}
          />
        </label>
        <label className="pg-field">
          담당자 이름
          <input
            className="pg-input"
            required
            maxLength={PERSON_NAME_MAX}
            {...form.register("managerName")}
          />
        </label>
        <label className="pg-field">
          담당자 연락처
          <input
            className="pg-input"
            required
            inputMode="tel"
            autoComplete="off"
            pattern="[0-9\-]{9,13}"
            placeholder="숫자와 하이픈"
            {...form.register("managerPhone")}
          />
        </label>
      </div>
      {Object.entries(form.formState.errors).map(([field, error]) => (
        <p key={field} role="alert">
          {error.message}
        </p>
      ))}
      <button className="pg-btn primary" disabled={register.isPending}>
        기업 등록하기
      </button>
      {register.error && <ErrorNote error={register.error} />}
    </form>
  );
}

// 기업 목록 화면에서 고른 기업의 승인 상태·증빙·재신청이다. 승인 대기 게이트와 같은 훅·부품을 쓴다.
export function CompanyStatus({ company }: { company: Company }) {
  const { query, refresh } = useRegistrationStatus(company);
  const retry = useRetryRegistration(company.companyId, () => undefined);
  useCompanyNotFound(company.companyId, query.error, retry.error);
  return (
    <>
      {query.data && (
        <p>
          {
            { APPROVED: "승인", PENDING: "승인 대기", REJECTED: "반려" }[
              query.data.status
            ]
          }{" "}
          {query.data.reason}
        </p>
      )}
      <button className="pg-btn" onClick={() => void refresh()}>
        승인 상태 확인
      </button>
      <CompanyDocuments companyId={company.companyId} />
      {query.data?.status === "REJECTED" && (
        <button
          className="pg-btn"
          disabled={retry.isPending}
          onClick={() => retry.mutate()}
        >
          정보 수정 후 다시 신청
        </button>
      )}
      {retry.data && <p>재신청을 접수했어요.</p>}
      {[query.error, retry.error].map(
        (error, i) => error && <ErrorNote key={i} error={error} />,
      )}
    </>
  );
}
