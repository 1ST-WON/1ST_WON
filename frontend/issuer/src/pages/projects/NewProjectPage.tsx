import { Link, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { issuerApi } from "@/shared/api/browser-auth";
import {
  isSameIssuerSession,
  rememberIssuerSession,
} from "@/shared/api/sessionGuard";
import { useCompany } from "@/features/company/hooks/useCompany";
import { isMockMode } from "@/shared/config/env";
import { zodResolver } from "@/shared/lib/zodResolver";
import { unwrap, useIdempotencyKey } from "@/features/projects/api";
import { Card, ErrorNote } from "@/features/projects/components/ui";

const WON = /^[1-9]\d{0,18}$/;
const SAMPLE = {
  name: "WattON Biz 1.0",
  summary:
    "AI 전력 사용 패턴 분석 기술을 보유한 WattON의 소상공인용 전력관리기기 생산·판매 사업입니다.",
  fundingPurpose: "외주 생산 및 초도 양산 비용",
  businessCost: "400000000",
};

const notBlank = (message: string) =>
  z.string().refine((value) => value.trim().length > 0, message);

// 금액은 문자열 그대로 보낸다. 숫자로 바꾸지 않는다.
const projectSchema = z.object({
  name: z.string().trim().min(1, "사업명을 입력해 주세요."),
  summary: notBlank("사업 내용을 입력해 주세요."),
  fundingPurpose: notBlank("자금 사용 목적을 입력해 주세요."),
  businessCost: z
    .string()
    .regex(WON, "총사업비는 0보다 큰 숫자로 입력해 주세요."),
});
type ProjectValues = z.infer<typeof projectSchema>;
type FieldName = keyof ProjectValues;

export default function NewProjectPage() {
  const company = useCompany();
  const navigate = useNavigate();
  const client = useQueryClient();
  const key = useIdempotencyKey();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ProjectValues>({
    resolver: zodResolver(projectSchema),
    defaultValues: {
      name: "",
      summary: "",
      fundingPurpose: "",
      businessCost: "",
    },
  });

  const create = useMutation({
    mutationFn: (values: ProjectValues) =>
      unwrap(
        issuerApi.POST("/api/v1/projects", {
          params: { header: { "Idempotency-Key": key.current() } },
          body: { ...values, companyId: company!.companyId },
        }),
      ),
    onMutate: rememberIssuerSession,
    onSuccess: async (data, _values, started) => {
      key.renew();
      if (!isSameIssuerSession(started)) return;
      await client.invalidateQueries({ queryKey: ["projects"] });
      if (!isSameIssuerSession(started)) return;
      navigate(`/projects/${data.projectId}/overview`);
    },
  });

  const cost = register("businessCost");
  const field = (
    name: FieldName,
    label: string,
    extra?: { area?: boolean; suffix?: string; full?: boolean },
  ) => (
    <div className={`pg-field ${extra?.full ? "full" : ""}`}>
      <label htmlFor={name}>{label}</label>
      <div className={extra?.suffix ? "pg-suffix" : undefined}>
        {extra?.area ? (
          <textarea
            id={name}
            className="pg-input"
            aria-invalid={errors[name] ? true : undefined}
            {...register(name)}
          />
        ) : name === "businessCost" ? (
          <input
            id={name}
            className="pg-input"
            autoComplete="off"
            inputMode="numeric"
            aria-invalid={errors[name] ? true : undefined}
            {...cost}
            onChange={(e) => {
              e.target.value = e.target.value.replace(/\D/g, "");
              void cost.onChange(e);
            }}
          />
        ) : (
          <input
            id={name}
            className="pg-input"
            autoComplete="off"
            aria-invalid={errors[name] ? true : undefined}
            {...register(name)}
          />
        )}
        {extra?.suffix && <span>{extra.suffix}</span>}
      </div>
      {errors[name] && (
        <div role="alert" className="pg-err">
          {errors[name].message}
        </div>
      )}
    </div>
  );

  if (company?.status !== "APPROVED")
    return <Link to="/companies">기업 승인 상태를 확인해 주세요.</Link>;
  return (
    <>
      <div className="pg-title">
        <div>
          <div className="pg-crumb">
            <Link to="/projects">사업 관리</Link> › 사업 등록
          </div>
          <h1>사업 등록</h1>
          <p>희망 조건을 입력해 주세요. 확정 조건은 증권사가 별도로 정해요.</p>
        </div>
        {isMockMode && (
          <button
            className="pg-btn"
            type="button"
            onClick={() => reset(SAMPLE)}
          >
            WattON 예시 채우기
          </button>
        )}
      </div>
      <Card>
        <form
          noValidate
          onSubmit={handleSubmit((values) => create.mutate(values))}
        >
          <div className="pg-form-grid">
            <p>등록 기업 · {company?.name}</p>
            {field("name", "사업명", { full: true })}
            {field("summary", "사업 내용", { area: true, full: true })}
            {field("fundingPurpose", "자금 사용 목적", {
              area: true,
              full: true,
            })}
            {field("businessCost", "총사업비", { suffix: "원" })}
          </div>
          {create.isError && <ErrorNote error={create.error} />}
          <div
            className="pg-row"
            style={{ justifyContent: "flex-end", marginTop: 8 }}
          >
            <Link className="pg-btn" to="/projects">
              취소
            </Link>
            <button
              className="pg-btn primary"
              type="submit"
              disabled={create.isPending}
            >
              {create.isPending ? "등록 중…" : "사업 등록"}
            </button>
          </div>
        </form>
      </Card>
    </>
  );
}
