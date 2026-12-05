import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { issuerApi } from "@/shared/api/browser-auth";
import { isMockMode, MOCK_COMPANY_ID } from "@/shared/config/env";
import { unwrap, useIdempotencyKey } from "@/features/projects/api";
import { Card, ErrorNote } from "@/features/projects/components/ui";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const WON = /^[1-9]\d{0,18}$/;
const SAMPLE = {
  name: "WattON Biz 1.0",
  summary:
    "AI 전력 사용 패턴 분석 기술을 보유한 WattON의 소상공인용 전력관리기기 생산·판매 사업입니다.",
  fundingPurpose: "외주 생산 및 초도 양산 비용",
  businessCost: "400000000",
};

type Values = typeof SAMPLE & { companyId: string };
type Errors = Partial<Record<keyof Values, string>>;

function validate(values: Values): Errors {
  const errors: Errors = {};
  if (!UUID.test(values.companyId))
    errors.companyId = "기업 ID 형식을 확인해 주세요.";
  if (!values.name.trim()) errors.name = "사업명을 입력해 주세요.";
  if (!values.summary.trim()) errors.summary = "사업 내용을 입력해 주세요.";
  if (!values.fundingPurpose.trim())
    errors.fundingPurpose = "자금 사용 목적을 입력해 주세요.";
  if (!WON.test(values.businessCost))
    errors.businessCost = "총사업비는 0보다 큰 숫자로 입력해 주세요.";
  return errors;
}

export default function NewProjectPage() {
  const navigate = useNavigate();
  const client = useQueryClient();
  const key = useIdempotencyKey();
  const [values, setValues] = useState<Values>({
    companyId: isMockMode ? MOCK_COMPANY_ID : "",
    name: "",
    summary: "",
    fundingPurpose: "",
    businessCost: "",
  });
  const [errors, setErrors] = useState<Errors>({});

  const create = useMutation({
    mutationFn: () =>
      unwrap(
        issuerApi.POST("/api/v1/projects", {
          params: { header: { "Idempotency-Key": key.current() } },
          body: { ...values, name: values.name.trim() },
        }),
      ),
    onSuccess: async (data) => {
      key.renew();
      await client.invalidateQueries({ queryKey: ["projects"] });
      navigate(`/projects/${data.projectId}/overview`);
    },
  });

  const set = (name: keyof Values, value: string) =>
    setValues((prev) => ({ ...prev, [name]: value }));
  const submit = () => {
    const found = validate(values);
    setErrors(found);
    if (Object.keys(found).length === 0) create.mutate();
  };
  const field = (
    name: keyof Values,
    label: string,
    extra?: { area?: boolean; suffix?: string; hint?: string; full?: boolean },
  ) => (
    <div className={`pg-field ${extra?.full ? "full" : ""}`}>
      <label htmlFor={name}>{label}</label>
      <div className={extra?.suffix ? "pg-suffix" : undefined}>
        {extra?.area ? (
          <textarea
            id={name}
            className="pg-input"
            value={values[name]}
            aria-invalid={errors[name] ? true : undefined}
            onChange={(e) => set(name, e.target.value)}
          />
        ) : (
          <input
            id={name}
            className="pg-input"
            autoComplete="off"
            inputMode={extra?.suffix ? "numeric" : undefined}
            value={values[name]}
            aria-invalid={errors[name] ? true : undefined}
            onChange={(e) =>
              set(
                name,
                extra?.suffix
                  ? e.target.value.replace(/\D/g, "")
                  : e.target.value,
              )
            }
          />
        )}
        {extra?.suffix && <span>{extra.suffix}</span>}
      </div>
      {extra?.hint && <div className="pg-hint">{extra.hint}</div>}
      {errors[name] && (
        <div role="alert" className="pg-err">
          {errors[name]}
        </div>
      )}
    </div>
  );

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
            onClick={() => setValues((prev) => ({ ...prev, ...SAMPLE }))}
          >
            WattON 예시 채우기
          </button>
        )}
      </div>
      <Card>
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <div className="pg-form-grid">
            {field("companyId", "기업 ID", {
              full: true,
              hint: isMockMode
                ? undefined
                : "기업 등록 승인 뒤 받은 기업 ID를 입력해 주세요.",
            })}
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
