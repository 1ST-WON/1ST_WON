import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import {
  CLOSEOUT_STATUS,
  CONTRACT_STATUS,
  DISTRIBUTION_STATUS,
  FUNDING_STATUS,
  ISSUANCE_STATUS,
  OFFERING_STATUS,
  PROJECT_STATUS,
  REPORT_STATUS,
  REVIEW_STATUS,
  SECURITY_STATUS,
  UNKNOWN_STATUS,
  dateOnly,
  dateTime,
  failureReasonLabel,
  roundDisplay,
  statusLabel,
  type StatusLabel,
} from "./labels";

test("UTC 자정 경계 시각은 KST로 바꾸고 날짜 전용 값은 원래 날짜로 둔다", () => {
  // given
  const beforeUtcMidnight = "2026-12-05T15:05:00Z";
  const reportPeriodEnd = "2026-12-05";

  // when
  const displayed = [dateTime(beforeUtcMidnight), dateOnly(reportPeriodEnd)];

  // then
  assert.deepEqual(displayed, ["2026-12-06 00:05", "2026-12-05"]);
});

type SchemaEnum = { enum?: string[] };
const SPEC = JSON.parse(
  readFileSync(
    resolve(process.cwd(), "../../backend/issuer/openapi.json"),
    "utf8",
  ),
) as {
  components: { schemas: Record<string, SchemaEnum> };
  paths: Record<string, Record<string, unknown>>;
};
const reportStatusEnum = () => {
  const report = SPEC.paths["/api/v1/projects/{id}/performance-reports"]
    .get as {
    responses: Record<string, { content: Record<string, { schema: unknown }> }>;
  };
  const schema = report.responses["200"].content["application/json"].schema as {
    properties: {
      items: {
        items: { properties: { reviewStatus: SchemaEnum } };
      };
    };
  };
  return schema.properties.items.items.properties.reviewStatus.enum ?? [];
};

test("명세의 모든 상태 값에 라벨이 있고 원문이나 확인 필요로 보이지 않는다", () => {
  // given
  const cases: [string[], Record<string, StatusLabel>][] = [
    [SPEC.components.schemas.ContractStatus.enum ?? [], CONTRACT_STATUS],
    [SPEC.components.schemas.OfferingStatus.enum ?? [], OFFERING_STATUS],
    [SPEC.components.schemas.IssuanceStatus.enum ?? [], ISSUANCE_STATUS],
    [
      SPEC.components.schemas.FundingSettlementStatus.enum ?? [],
      FUNDING_STATUS,
    ],
    [
      SPEC.components.schemas.SecurityLifecycleStatus.enum ?? [],
      SECURITY_STATUS,
    ],
    [SPEC.components.schemas.CloseoutStatus.enum ?? [], CLOSEOUT_STATUS],
    [
      SPEC.components.schemas.DistributionRoundStatus.enum ?? [],
      DISTRIBUTION_STATUS,
    ],
    [SPEC.components.schemas.ProjectReviewStatus.enum ?? [], REVIEW_STATUS],
    [SPEC.components.schemas.ProjectStatus.enum ?? [], PROJECT_STATUS],
    [reportStatusEnum(), REPORT_STATUS],
  ];

  // when
  const missing = cases.flatMap(([values, labels]) =>
    values.filter((value) => {
      const shown = statusLabel(labels, value).label;
      return shown === UNKNOWN_STATUS.label || shown === value;
    }),
  );
  const reasons = (
    SPEC.components.schemas.AllocationFailureReason.enum ?? []
  ).map(failureReasonLabel);

  // then
  assert.ok(cases.every(([values]) => values.length > 0));
  assert.deepEqual(missing, []);
  assert.deepEqual(reasons, ["모집 미달", "납입 미달"]);
});

test("명세에 없는 상태 값은 원문 대신 확인 필요로 보여 준다", () => {
  // given
  const unknown = "SOMETHING_NEW";

  // when
  const shown = [
    statusLabel(OFFERING_STATUS, unknown),
    statusLabel(CLOSEOUT_STATUS, "constructor"),
    statusLabel(CONTRACT_STATUS, null),
    roundDisplay({
      status: unknown,
      payoutRequestId: null,
      totalPayableAmount: "1",
    }),
  ].map((label) => label.label);
  const reason = failureReasonLabel(unknown);

  // then
  assert.deepEqual(shown, ["확인 필요", "확인 필요", "확인 필요", "확인 필요"]);
  assert.equal(reason, "확인 필요");
});

test("공모 완료와 종료 전 라벨은 결정한 문구를 쓴다", () => {
  // given
  const values = ["COMPLETED", "PENDING"] as const;

  // when
  const shown = [
    statusLabel(OFFERING_STATUS, values[0]).label,
    statusLabel(CLOSEOUT_STATUS, values[1]).label,
  ];

  // then
  assert.deepEqual(shown, ["공모 완료", "종료 전"]);
});
