# DB 데이터 사전

첨부 v2 데이터 사전을 기반으로 #92가 실제 적용한 컬럼 정의다. 세 서비스의 인증·업무 테이블 82개를 포함한다. 시간대가 있는 시각은 UTC로 교환하며 금액과 좌수는 API에서 정수 문자열을 사용한다.

서비스 사이에는 논리 참조를 사용한다. `broker.payout_requests.requested_by`는 요청한 발행 기업의 UUID이며, `broker.sessions.user_id`와 실제 직원 참조는 bigint다. `broker.users.created_at`은 기존 행에서 NULL을 허용한다.

## `issuer.users`

[DDL](../flyway/sql/V20261130070311__create_issuer_users.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | bigint | 아니오 | `IDENTITY` | PK |
| `login_id` | text | 아니오 | — | UK |
| `role` | text | 아니오 | — |  |
| `status` | text | 아니오 | — |  |
| `password_hash` | text | 예 | — |  |

## `broker.users`

[프로필 및 생성 시각 확장](../flyway/sql/V20261201133239__extend_service_accounts.sql) · [최초 생성](../flyway/sql/V20261201035127__create_broker_users.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | bigint | 아니오 | `IDENTITY` | PK |
| `login_id` | text | 아니오 | — | UK |
| `role` | text | 아니오 | — |  |
| `status` | text | 아니오 | — |  |
| `password_hash` | text | 예 | — |  |
| `name` | text | 예 | — |  |
| `created_at` | timestamp with time zone | 예 | `now()` |  |

## `broker.sessions`

[DDL](../flyway/sql/V20261201133239__extend_service_accounts.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | PK |
| `user_id` | bigint | 아니오 | — | FK |
| `token_hash` | text | 아니오 | — | UK |
| `status` | text | 아니오 | `'ACTIVE'::text` |  |
| `expires_at` | timestamp with time zone | 아니오 | — |  |
| `created_at` | timestamp with time zone | 아니오 | `now()` |  |

## `issuer.sessions`

[DDL](../flyway/sql/V20261201133239__extend_service_accounts.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | PK |
| `user_id` | bigint | 아니오 | — | FK |
| `token_hash` | text | 아니오 | — | UK |
| `status` | text | 아니오 | `'ACTIVE'::text` |  |
| `expires_at` | timestamp with time zone | 아니오 | — |  |
| `created_at` | timestamp with time zone | 아니오 | `now()` |  |

## `mts.sessions`

[DDL](../flyway/sql/V20261201133239__extend_service_accounts.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | PK |
| `user_id` | bigint | 아니오 | — | FK |
| `token_hash` | text | 아니오 | — | UK |
| `status` | text | 아니오 | `'ACTIVE'::text` |  |
| `expires_at` | timestamp with time zone | 아니오 | — |  |
| `created_at` | timestamp with time zone | 아니오 | `now()` |  |

## `mts.users`

[DDL](../flyway/sql/V20261201081756__create_mts_users_investors.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | bigint | 아니오 | `IDENTITY` | PK |
| `login_id` | text | 아니오 | — | UK |
| `role` | text | 아니오 | — |  |
| `status` | text | 아니오 | — |  |
| `password_hash` | text | 예 | — |  |

## `mts.investors`

[DDL](../flyway/sql/V20261201081756__create_mts_users_investors.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | bigint | 아니오 | `IDENTITY` | PK |
| `user_id` | bigint | 아니오 | — | FK, UK |
| `customer_code` | text | 아니오 | — | UK |
| `name` | text | 아니오 | — |  |
| `status` | text | 아니오 | — |  |

## `broker.idempotency_records`

[DDL](../flyway/sql/V20261201133242__create_service_integration_tables.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | PK |
| `actor_id` | text | 아니오 | — | UK |
| `route` | text | 아니오 | — | UK |
| `key` | text | 아니오 | — | UK |
| `request_hash` | text | 아니오 | — |  |
| `resource_id` | text | 예 | — |  |
| `response_code` | integer | 예 | — |  |
| `response_body` | jsonb | 예 | — |  |
| `created_at` | timestamp with time zone | 아니오 | `now()` |  |

## `broker.integration_inboxes`

[DDL](../flyway/sql/V20261201133242__create_service_integration_tables.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `source_service` | text | 아니오 | — | PK |
| `event_id` | uuid | 아니오 | — | PK |
| `processed_at` | timestamp with time zone | 아니오 | `now()` |  |

## `broker.integration_outboxes`

[DDL](../flyway/sql/V20261201133242__create_service_integration_tables.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | PK |
| `event_type` | text | 아니오 | — |  |
| `aggregate_id` | text | 아니오 | — |  |
| `payload` | jsonb | 아니오 | — |  |
| `status` | text | 아니오 | `'PENDING'::text` |  |
| `created_at` | timestamp with time zone | 아니오 | `now()` |  |
| `delivered_at` | timestamp with time zone | 예 | — |  |

## `issuer.idempotency_records`

[DDL](../flyway/sql/V20261201133242__create_service_integration_tables.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | PK |
| `actor_id` | text | 아니오 | — | UK |
| `route` | text | 아니오 | — | UK |
| `key` | text | 아니오 | — | UK |
| `request_hash` | text | 아니오 | — |  |
| `resource_id` | text | 예 | — |  |
| `response_code` | integer | 예 | — |  |
| `response_body` | jsonb | 예 | — |  |
| `created_at` | timestamp with time zone | 아니오 | `now()` |  |

## `issuer.integration_inboxes`

[DDL](../flyway/sql/V20261201133242__create_service_integration_tables.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `source_service` | text | 아니오 | — | PK |
| `event_id` | uuid | 아니오 | — | PK |
| `processed_at` | timestamp with time zone | 아니오 | `now()` |  |

## `issuer.integration_outboxes`

[DDL](../flyway/sql/V20261201133242__create_service_integration_tables.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | PK |
| `event_type` | text | 아니오 | — |  |
| `aggregate_id` | text | 아니오 | — |  |
| `payload` | jsonb | 아니오 | — |  |
| `status` | text | 아니오 | `'PENDING'::text` |  |
| `created_at` | timestamp with time zone | 아니오 | `now()` |  |
| `delivered_at` | timestamp with time zone | 예 | — |  |

## `mts.idempotency_records`

[DDL](../flyway/sql/V20261201133242__create_service_integration_tables.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | PK |
| `actor_id` | text | 아니오 | — | UK |
| `route` | text | 아니오 | — | UK |
| `key` | text | 아니오 | — | UK |
| `request_hash` | text | 아니오 | — |  |
| `resource_id` | text | 예 | — |  |
| `response_code` | integer | 예 | — |  |
| `response_body` | jsonb | 예 | — |  |
| `created_at` | timestamp with time zone | 아니오 | `now()` |  |

## `mts.integration_outboxes`

[DDL](../flyway/sql/V20261201133242__create_service_integration_tables.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | PK |
| `event_type` | text | 아니오 | — |  |
| `aggregate_id` | text | 아니오 | — |  |
| `payload` | jsonb | 아니오 | — |  |
| `status` | text | 아니오 | `'PENDING'::text` |  |
| `created_at` | timestamp with time zone | 아니오 | `now()` |  |
| `delivered_at` | timestamp with time zone | 예 | — |  |

## `issuer.companies`

[DDL](../flyway/sql/V20261201133243__create_issuer_companies_and_projects.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | PK |
| `business_number` | text | 아니오 | — | UK |
| `name` | text | 아니오 | — |  |
| `status` | text | 아니오 | `'PENDING'::text` |  |

## `issuer.company_documents`

[DDL](../flyway/sql/V20261201133243__create_issuer_companies_and_projects.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | PK |
| `company_id` | uuid | 아니오 | — | FK |
| `document_type` | text | 아니오 | — |  |
| `version` | integer | 아니오 | `0` |  |
| `object_ref` | text | 아니오 | — |  |
| `checksum` | text | 아니오 | — |  |
| `uploaded_at` | timestamp with time zone | 아니오 | `now()` |  |
| `uploaded_by` | bigint | 아니오 | — | FK |

## `issuer.company_members`

[DDL](../flyway/sql/V20261201133243__create_issuer_companies_and_projects.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `company_id` | uuid | 아니오 | — | FK, PK |
| `user_id` | bigint | 아니오 | — | PK, FK |
| `role` | text | 아니오 | — |  |

## `issuer.performance_reports`

[DDL](../flyway/sql/V20261201133243__create_issuer_companies_and_projects.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | PK |
| `project_id` | uuid | 아니오 | — | FK |
| `period_start` | date | 아니오 | — |  |
| `period_end` | date | 아니오 | — |  |
| `summary` | text | 아니오 | — |  |
| `submitted_at` | timestamp with time zone | 아니오 | — |  |

## `issuer.project_documents`

[DDL](../flyway/sql/V20261201133243__create_issuer_companies_and_projects.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | PK |
| `project_id` | uuid | 아니오 | — | FK |
| `document_type` | text | 아니오 | — |  |
| `version` | integer | 아니오 | `0` |  |
| `object_ref` | text | 아니오 | — |  |
| `checksum` | text | 아니오 | — |  |
| `uploaded_at` | timestamp with time zone | 아니오 | `now()` |  |
| `uploaded_by` | bigint | 아니오 | — | FK |

## `issuer.projects`

[DDL](../flyway/sql/V20261201133243__create_issuer_companies_and_projects.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | PK |
| `company_id` | uuid | 아니오 | — | FK |
| `name` | text | 아니오 | — |  |
| `summary` | text | 아니오 | — |  |
| `funding_purpose` | text | 아니오 | — |  |
| `business_cost` | numeric(19,0) | 아니오 | — |  |
| `status` | text | 아니오 | `'DRAFT'::text` |  |

## `issuer.report_documents`

[DDL](../flyway/sql/V20261201133243__create_issuer_companies_and_projects.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `report_id` | uuid | 아니오 | — | PK, FK |
| `document_id` | uuid | 아니오 | — | FK, PK |

## `broker.company_decisions`

[DDL](../flyway/sql/V20261201133245__create_broker_reviews_and_offerings.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | PK |
| `company_id` | uuid | 아니오 | — |  |
| `decision` | text | 아니오 | — |  |
| `reason` | text | 예 | — |  |
| `decided_at` | timestamp with time zone | 아니오 | — |  |
| `staff_id` | bigint | 아니오 | — | FK |
| `evidence_ref` | text | 예 | — |  |

## `broker.investment_contracts`

[DDL](../flyway/sql/V20261201133245__create_broker_reviews_and_offerings.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | PK |
| `application_id` | uuid | 아니오 | — | FK, UK |
| `version` | integer | 아니오 | `0` | UK |
| `terms_ref` | text | 아니오 | — |  |
| `accepted_at` | timestamp with time zone | 예 | — |  |
| `status` | text | 아니오 | `'PROPOSED'::text` |  |
| `accepted_by` | bigint | 예 | — |  |

## `broker.issuance_applications`

[DDL](../flyway/sql/V20261201133245__create_broker_reviews_and_offerings.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | PK |
| `review_id` | uuid | 아니오 | — | FK |
| `desired_quantity` | numeric(78,0) | 아니오 | — |  |
| `desired_unit_price` | numeric(19,0) | 아니오 | — |  |
| `status` | text | 아니오 | `'SUBMITTED'::text` |  |

## `broker.offering_filings`

[DDL](../flyway/sql/V20261201133245__create_broker_reviews_and_offerings.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | PK |
| `offering_id` | uuid | 아니오 | — | FK |
| `external_reference` | text | 예 | — |  |
| `decision` | text | 예 | — |  |
| `effective_at` | timestamp with time zone | 예 | — |  |

## `broker.offerings`

[DDL](../flyway/sql/V20261201133245__create_broker_reviews_and_offerings.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | PK |
| `application_id` | uuid | 아니오 | — | FK |
| `target_quantity` | numeric(78,0) | 아니오 | — |  |
| `unit_price` | numeric(19,0) | 아니오 | — |  |
| `subscription_limit` | numeric(78,0) | 아니오 | — |  |
| `margin_rate_bps` | integer | 아니오 | — |  |
| `opens_at` | timestamp with time zone | 예 | — |  |
| `closes_at` | timestamp with time zone | 예 | — |  |
| `status` | text | 아니오 | `'DRAFT'::text` |  |
| `version` | bigint | 아니오 | `0` |  |
| `published_at` | timestamp with time zone | 예 | — |  |
| `title` | text | 아니오 | — |  |
| `risk_summary` | text | 예 | — |  |
| `disclosure_version` | integer | 아니오 | — |  |
| `disclosure_ref` | text | 예 | — |  |

## `broker.project_reviews`

[DDL](../flyway/sql/V20261201133245__create_broker_reviews_and_offerings.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | PK |
| `external_project_id` | uuid | 아니오 | — |  |
| `status` | text | 아니오 | `'RECEIVED'::text` |  |

## `broker.review_actions`

[DDL](../flyway/sql/V20261201133245__create_broker_reviews_and_offerings.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | PK |
| `review_id` | uuid | 아니오 | — | FK |
| `staff_id` | bigint | 아니오 | — | FK |
| `action_type` | text | 아니오 | — |  |
| `reason` | text | 예 | — |  |
| `occurred_at` | timestamp with time zone | 아니오 | `now()` |  |

## `broker.review_document_refs`

[DDL](../flyway/sql/V20261201133245__create_broker_reviews_and_offerings.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `review_id` | uuid | 아니오 | — | PK, FK |
| `external_document_id` | uuid | 아니오 | — | PK |
| `version` | integer | 아니오 | `0` |  |
| `object_ref` | text | 아니오 | — |  |
| `checksum` | text | 아니오 | — |  |

## `broker.securities`

[DDL](../flyway/sql/V20261201133245__create_broker_reviews_and_offerings.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | PK |
| `offering_id` | uuid | 아니오 | — | FK, UK |
| `lifecycle_status` | text | 아니오 | `'PREPARING'::text` |  |
| `version` | bigint | 아니오 | `0` |  |
| `security_code` | text | 아니오 | — | UK |
| `name` | text | 아니오 | — |  |
| `trading_status` | text | 아니오 | `'NOT_OPEN'::text` |  |
| `trading_opened_at` | timestamp with time zone | 예 | — |  |
| `fee_rate_bps` | integer | 아니오 | — |  |

## `broker.valuations`

[DDL](../flyway/sql/V20261201133245__create_broker_reviews_and_offerings.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | PK |
| `review_id` | uuid | 아니오 | — | FK |
| `estimated_value` | numeric(19,0) | 아니오 | — |  |
| `outcome` | text | 아니오 | — |  |
| `summary` | text | 아니오 | — |  |
| `evaluated_at` | timestamp with time zone | 아니오 | — |  |

## `broker.institutions`

[DDL](../flyway/sql/V20261201133247__create_broker_investors_and_accounts.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | PK |
| `institution_code` | text | 아니오 | — | UK |

## `broker.investor_verifications`

[DDL](../flyway/sql/V20261201133247__create_broker_investors_and_accounts.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | PK |
| `investor_id` | uuid | 아니오 | — | FK |
| `verification_type` | text | 아니오 | — |  |
| `status` | text | 아니오 | `'PENDING'::text` |  |
| `verified_by` | bigint | 예 | — | FK |
| `verified_at` | timestamp with time zone | 예 | — |  |
| `expires_at` | timestamp with time zone | 예 | — |  |

## `broker.investors`

[DDL](../flyway/sql/V20261201133247__create_broker_investors_and_accounts.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | PK |
| `status` | text | 아니오 | `'PENDING'::text` |  |
| `identity_record_ref` | text | 예 | — |  |
| `mts_user_id` | bigint | 예 | — | UK |

## `broker.securities_accounts`

[DDL](../flyway/sql/V20261201133247__create_broker_investors_and_accounts.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | PK |
| `investor_id` | uuid | 아니오 | — | FK |
| `institution_id` | uuid | 아니오 | — | FK |
| `status` | text | 아니오 | `'PENDING'::text` |  |
| `subscription_enabled` | boolean | 아니오 | `false` |  |
| `trading_enabled` | boolean | 아니오 | `false` |  |

## `broker.wallet_bindings`

[DDL](../flyway/sql/V20261201133247__create_broker_investors_and_accounts.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | PK |
| `account_id` | uuid | 아니오 | — | FK |
| `chain_id` | bigint | 아니오 | — |  |
| `wallet_address` | text | 아니오 | — |  |
| `valid_from` | timestamp with time zone | 아니오 | — |  |
| `valid_to` | timestamp with time zone | 예 | — |  |
| `status` | text | 아니오 | `'ACTIVE'::text` |  |

## `broker.chain_attempts`

[DDL](../flyway/sql/V20261201133248__create_broker_chain_operations.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | UK, PK |
| `operation_id` | uuid | 아니오 | — | FK |
| `chain_id` | bigint | 아니오 | — | UK, FK |
| `signer_address` | text | 아니오 | — |  |
| `nonce` | numeric(78,0) | 아니오 | — |  |
| `tx_hash` | text | 예 | — | UK |
| `submission_status` | text | 아니오 | `'CREATED'::text` |  |
| `receipt_status` | integer | 예 | — |  |
| `block_number` | bigint | 예 | — |  |
| `block_hash` | text | 예 | — |  |
| `submitted_at` | timestamp with time zone | 예 | — |  |
| `failure_code` | text | 예 | — |  |
| `step_id` | uuid | 아니오 | — | FK |
| `signed_at` | timestamp with time zone | 예 | — |  |
| `finalized_at` | timestamp with time zone | 예 | — |  |
| `gas_used` | numeric(78,0) | 예 | — |  |
| `effective_gas_price` | numeric(78,0) | 예 | — |  |

## `broker.chain_events`

[DDL](../flyway/sql/V20261201133248__create_broker_chain_operations.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | PK |
| `attempt_id` | uuid | 아니오 | — | FK |
| `chain_id` | bigint | 아니오 | — | FK, UK |
| `tx_hash` | text | 아니오 | — | FK, UK |
| `log_index` | integer | 아니오 | — | UK |
| `emitter_address` | text | 아니오 | — |  |
| `event_signature` | text | 아니오 | — |  |
| `block_hash` | text | 아니오 | — |  |
| `block_number` | bigint | 아니오 | — |  |
| `decoded_payload` | jsonb | 아니오 | — |  |
| `status` | text | 아니오 | `'OBSERVED'::text` |  |

## `broker.chain_operation_steps`

[DDL](../flyway/sql/V20261201133248__create_broker_chain_operations.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | UK, PK |
| `operation_id` | uuid | 아니오 | — | UK, FK |
| `step_type` | text | 아니오 | — |  |
| `sequence` | integer | 아니오 | — | UK |
| `status` | text | 아니오 | `'PENDING'::text` |  |

## `broker.chain_operations`

[DDL](../flyway/sql/V20261201133248__create_broker_chain_operations.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | UK, PK |
| `security_id` | uuid | 아니오 | — | FK |
| `operation_type` | text | 아니오 | — | UK |
| `business_id` | uuid | 아니오 | — | UK |
| `work_key` | text | 아니오 | — | UK |
| `payload_hash` | text | 아니오 | — |  |
| `status` | text | 아니오 | `'PENDING'::text` |  |
| `phase` | text | 아니오 | `'VALIDATE'::text` |  |
| `chain_id` | bigint | 아니오 | — | UK |
| `created_at` | timestamp with time zone | 아니오 | `now()` |  |
| `updated_at` | timestamp with time zone | 아니오 | `now()` |  |
| `failure_code` | text | 예 | — |  |
| `completed_at` | timestamp with time zone | 예 | — |  |

## `broker.chain_poll_cursors`

[DDL](../flyway/sql/V20261201133248__create_broker_chain_operations.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `chain_id` | bigint | 아니오 | — | PK |
| `stream` | text | 아니오 | — | PK |
| `last_processed_block` | bigint | 아니오 | — |  |
| `block_hash` | text | 아니오 | — |  |

## `broker.claim_registrations`

[DDL](../flyway/sql/V20261201133249__create_broker_contracts_and_identity.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | PK |
| `identity_registration_id` | uuid | 아니오 | — | FK |
| `claim_topic` | numeric(78,0) | 아니오 | — |  |
| `claim_issuer_address` | text | 아니오 | — |  |
| `status` | text | 아니오 | `'PENDING'::text` |  |

## `broker.contract_registrations`

[DDL](../flyway/sql/V20261201133249__create_broker_contracts_and_identity.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | PK |
| `security_id` | uuid | 아니오 | — | FK |
| `chain_id` | bigint | 아니오 | — |  |
| `contract_type` | text | 아니오 | — |  |
| `contract_address` | text | 아니오 | — |  |
| `abi_version` | text | 아니오 | — |  |
| `implementation_version` | text | 예 | — |  |
| `factory_salt` | text | 예 | — |  |
| `code_hash` | text | 예 | — |  |
| `deployment_tx_hash` | text | 예 | — |  |
| `verified_block_hash` | text | 예 | — |  |
| `status` | text | 아니오 | `'PENDING'::text` |  |
| `verified_at` | timestamp with time zone | 예 | — |  |

## `broker.contract_role_bindings`

[DDL](../flyway/sql/V20261201133249__create_broker_contracts_and_identity.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | PK |
| `contract_id` | uuid | 아니오 | — | FK |
| `role_type` | text | 아니오 | — |  |
| `address` | text | 아니오 | — |  |
| `verified_block_hash` | text | 예 | — |  |

## `broker.identity_registrations`

[DDL](../flyway/sql/V20261201133249__create_broker_contracts_and_identity.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | PK |
| `security_id` | uuid | 아니오 | — | FK, UK |
| `wallet_binding_id` | uuid | 아니오 | — | UK, FK |
| `identity_address` | text | 예 | — |  |
| `status` | text | 아니오 | `'PENDING'::text` |  |
| `verified_block_hash` | text | 예 | — |  |
| `verification_record_id` | uuid | 아니오 | — | FK |
| `registered_at` | timestamp with time zone | 예 | — |  |
| `verified_at` | timestamp with time zone | 예 | — |  |

## `broker.token_restriction_actions`

[DDL](../flyway/sql/V20261201133249__create_broker_contracts_and_identity.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | PK |
| `security_id` | uuid | 아니오 | — | FK |
| `account_id` | uuid | 아니오 | — | FK |
| `restriction_type` | text | 아니오 | — |  |
| `quantity` | numeric(78,0) | 예 | — |  |
| `operation_id` | uuid | 아니오 | — | FK |
| `reason` | text | 아니오 | — |  |
| `status` | text | 아니오 | `'PENDING'::text` |  |
| `requested_by` | bigint | 아니오 | — | FK |

## `broker.trading_control_actions`

[DDL](../flyway/sql/V20261201133249__create_broker_contracts_and_identity.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | PK |
| `security_id` | uuid | 아니오 | — | FK |
| `control_type` | text | 아니오 | — |  |
| `operation_id` | uuid | 아니오 | — | FK |
| `reason` | text | 아니오 | — |  |
| `status` | text | 아니오 | `'PENDING'::text` |  |
| `requested_by` | bigint | 아니오 | — | FK |

## `broker.allocation_lines`

[DDL](../flyway/sql/V20261201133250__create_broker_subscriptions_and_issuance.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | UK, PK |
| `allocation_run_id` | uuid | 아니오 | — | FK, UK |
| `subscription_id` | uuid | 아니오 | — | UK, FK |
| `allocated_quantity` | numeric(78,0) | 아니오 | — |  |

## `broker.allocation_runs`

[DDL](../flyway/sql/V20261201133250__create_broker_subscriptions_and_issuance.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | PK |
| `offering_id` | uuid | 아니오 | — | FK |
| `version` | bigint | 아니오 | `0` |  |
| `valid_total` | numeric(78,0) | 아니오 | `0` |  |
| `allocated_total` | numeric(78,0) | 아니오 | `0` |  |
| `status` | text | 아니오 | `'PENDING'::text` |  |

## `broker.disclosure_acks`

[DDL](../flyway/sql/V20261201133250__create_broker_subscriptions_and_issuance.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | UK, PK |
| `account_id` | uuid | 아니오 | — | FK, UK |
| `offering_id` | uuid | 아니오 | — | UK, FK |
| `disclosure_version` | integer | 아니오 | — |  |
| `acknowledged_at` | timestamp with time zone | 아니오 | `now()` |  |

## `broker.electronic_registrations`

[DDL](../flyway/sql/V20261201133250__create_broker_subscriptions_and_issuance.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | UK, PK |
| `allocation_run_id` | uuid | 아니오 | — | FK, UK |
| `external_reference` | text | 예 | — |  |
| `approved_quantity` | numeric(78,0) | 예 | — |  |
| `status` | text | 아니오 | `'REQUESTED'::text` |  |
| `payment_reconciliation_id` | uuid | 아니오 | — | FK |

## `broker.funding_payouts`

[DDL](../flyway/sql/V20261201133250__create_broker_subscriptions_and_issuance.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | PK |
| `issuance_id` | uuid | 아니오 | — | FK, UK |
| `gross_amount` | numeric(19,0) | 아니오 | — |  |
| `fee_amount` | numeric(19,0) | 아니오 | — |  |
| `paid_amount` | numeric(19,0) | 아니오 | `0` |  |
| `status` | text | 아니오 | `'PENDING'::text` |  |

## `broker.initial_issuances`

[DDL](../flyway/sql/V20261201133250__create_broker_subscriptions_and_issuance.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | PK |
| `security_id` | uuid | 아니오 | — | FK, UK |
| `registration_id` | uuid | 아니오 | — | FK, UK |
| `manifest_hash` | text | 예 | — |  |
| `approved_total` | numeric(78,0) | 아니오 | — |  |
| `status` | text | 아니오 | `'PENDING'::text` |  |
| `allocation_run_id` | uuid | 아니오 | — | FK |
| `phase` | text | 아니오 | `'VALIDATE'::text` |  |
| `ledger_status` | text | 아니오 | `'PENDING'::text` |  |
| `issued_at` | timestamp with time zone | 예 | — |  |
| `reconciled_at` | timestamp with time zone | 예 | — |  |

## `broker.issuance_manifest_lines`

[DDL](../flyway/sql/V20261201133250__create_broker_subscriptions_and_issuance.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | PK |
| `issuance_id` | uuid | 아니오 | — | FK, UK |
| `account_id` | uuid | 아니오 | — | FK |
| `wallet_address` | text | 아니오 | — | UK |
| `quantity` | numeric(78,0) | 아니오 | — |  |

## `broker.owner_approvals`

[DDL](../flyway/sql/V20261201133250__create_broker_subscriptions_and_issuance.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | PK |
| `operation_id` | uuid | 아니오 | — | FK |
| `manifest_hash` | text | 아니오 | — |  |
| `signer_address` | text | 아니오 | — |  |
| `tx_hash` | text | 예 | — |  |
| `status` | text | 아니오 | `'PENDING'::text` |  |
| `verified_block_hash` | text | 예 | — |  |
| `verified_at` | timestamp with time zone | 예 | — |  |

## `broker.payment_reconciliation_runs`

[DDL](../flyway/sql/V20261201133250__create_broker_subscriptions_and_issuance.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | UK, PK |
| `allocation_run_id` | uuid | 아니오 | — | FK, UK |
| `valid_paid_quantity` | numeric(78,0) | 아니오 | `0` |  |
| `refunded_amount` | numeric(19,0) | 아니오 | `0` |  |
| `status` | text | 아니오 | `'PENDING'::text` |  |
| `completed_at` | timestamp with time zone | 예 | — |  |

## `broker.subscription_payments`

[DDL](../flyway/sql/V20261201133250__create_broker_subscriptions_and_issuance.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | PK |
| `allocation_run_id` | uuid | 아니오 | — | FK |
| `allocation_line_id` | uuid | 아니오 | — | FK |
| `valid_paid_quantity` | numeric(78,0) | 아니오 | `0` |  |
| `paid_amount` | numeric(19,0) | 아니오 | `0` |  |
| `refunded_amount` | numeric(19,0) | 아니오 | `0` |  |
| `status` | text | 아니오 | `'PENDING'::text` |  |

## `broker.subscriptions`

[DDL](../flyway/sql/V20261201133250__create_broker_subscriptions_and_issuance.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | PK |
| `account_id` | uuid | 아니오 | — | FK |
| `offering_id` | uuid | 아니오 | — | FK |
| `acknowledgment_id` | uuid | 아니오 | — | FK |
| `quantity` | numeric(78,0) | 아니오 | — |  |
| `required_margin` | numeric(19,0) | 아니오 | — |  |
| `received_at` | timestamp with time zone | 아니오 | `now()` |  |
| `status` | text | 아니오 | `'RECEIVED'::text` |  |

## `broker.exchange_order_attempts`

[DDL](../flyway/sql/V20261201133252__create_broker_orders_and_executions.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | PK |
| `order_id` | uuid | 아니오 | — | FK |
| `exchange_order_reference` | text | 예 | — |  |
| `status` | text | 아니오 | `'PENDING'::text` |  |

## `broker.execution_reservations`

[DDL](../flyway/sql/V20261201133252__create_broker_orders_and_executions.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | PK |
| `execution_id` | uuid | 아니오 | — | FK |
| `reservation_id` | uuid | 아니오 | — | FK |
| `reserved_quantity` | numeric(78,0) | 아니오 | `0` |  |
| `reserved_amount` | numeric(19,0) | 아니오 | `0` |  |
| `status` | text | 아니오 | `'RESERVED'::text` |  |

## `broker.executions`

[DDL](../flyway/sql/V20261201133252__create_broker_orders_and_executions.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | PK |
| `trade_id` | text | 아니오 | — | UK |
| `buy_order_id` | uuid | 아니오 | — | FK |
| `sell_order_id` | uuid | 아니오 | — | FK |
| `security_id` | uuid | 아니오 | — | FK |
| `quantity` | numeric(78,0) | 아니오 | — |  |
| `price` | numeric(19,0) | 아니오 | — |  |
| `executed_at` | timestamp with time zone | 아니오 | — |  |
| `status` | text | 아니오 | `'PENDING'::text` |  |
| `completed_at` | timestamp with time zone | 예 | — |  |
| `failure_code` | text | 예 | — |  |

## `broker.order_cancellations`

[DDL](../flyway/sql/V20261201133252__create_broker_orders_and_executions.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | PK |
| `order_id` | uuid | 아니오 | — | FK |
| `canceled_quantity` | numeric(78,0) | 아니오 | — |  |
| `canceled_at` | timestamp with time zone | 아니오 | — |  |

## `broker.order_reservations`

[DDL](../flyway/sql/V20261201133252__create_broker_orders_and_executions.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | PK |
| `order_id` | uuid | 아니오 | — | FK |
| `asset_type` | text | 아니오 | — |  |
| `reserved_quantity` | numeric(78,0) | 아니오 | `0` |  |
| `reserved_amount` | numeric(19,0) | 아니오 | `0` |  |
| `status` | text | 아니오 | `'RESERVED'::text` |  |

## `broker.trade_orders`

[DDL](../flyway/sql/V20261201133252__create_broker_orders_and_executions.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | UK, PK |
| `account_id` | uuid | 아니오 | — | FK |
| `security_id` | uuid | 아니오 | — | UK, FK |
| `side` | text | 아니오 | — |  |
| `quantity` | numeric(78,0) | 아니오 | — |  |
| `limit_price` | numeric(19,0) | 아니오 | — |  |
| `filled_quantity` | numeric(78,0) | 아니오 | `0` |  |
| `version` | bigint | 아니오 | `0` |  |
| `status` | text | 아니오 | `'RECEIVED'::text` |  |
| `canceled_quantity` | numeric(78,0) | 아니오 | `0` |  |
| `created_at` | timestamp with time zone | 아니오 | `now()` |  |

## `broker.cash_balances`

[DDL](../flyway/sql/V20261201133253__create_broker_settlements_and_ledgers.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `account_id` | uuid | 아니오 | — | FK, PK |
| `confirmed_amount` | numeric(19,0) | 아니오 | `0` |  |
| `reserved_amount` | numeric(19,0) | 아니오 | `0` |  |
| `version` | bigint | 아니오 | `0` |  |

## `broker.cash_ledger_entries`

[DDL](../flyway/sql/V20261201133253__create_broker_settlements_and_ledgers.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | PK |
| `account_id` | uuid | 아니오 | — | FK |
| `cash_settlement_id` | uuid | 예 | — | FK |
| `source_type` | text | 아니오 | — |  |
| `source_id` | uuid | 아니오 | — |  |
| `entry_type` | text | 아니오 | — |  |
| `signed_amount` | numeric(19,0) | 아니오 | — |  |
| `posted_at` | timestamp with time zone | 아니오 | `now()` |  |

## `broker.cash_settlements`

[DDL](../flyway/sql/V20261201133253__create_broker_settlements_and_ledgers.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | PK |
| `execution_id` | uuid | 아니오 | — | FK, UK |
| `gross_amount` | numeric(19,0) | 아니오 | — |  |
| `buy_fee` | numeric(19,0) | 아니오 | — |  |
| `sell_fee` | numeric(19,0) | 아니오 | — |  |
| `status` | text | 아니오 | `'PENDING'::text` |  |
| `settled_at` | timestamp with time zone | 예 | — |  |

## `broker.positions`

[DDL](../flyway/sql/V20261201133253__create_broker_settlements_and_ledgers.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `account_id` | uuid | 아니오 | — | FK, PK |
| `security_id` | uuid | 아니오 | — | PK, FK |
| `confirmed_quantity` | numeric(78,0) | 아니오 | `0` |  |
| `reserved_quantity` | numeric(78,0) | 아니오 | `0` |  |
| `ledger_version` | bigint | 아니오 | `0` |  |

## `broker.rights_ledger_entries`

[DDL](../flyway/sql/V20261201133253__create_broker_settlements_and_ledgers.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | PK |
| `account_id` | uuid | 아니오 | — | FK, UK |
| `security_id` | uuid | 아니오 | — | FK |
| `operation_id` | uuid | 아니오 | — | UK, FK |
| `tx_hash` | text | 아니오 | — |  |
| `log_index` | integer | 아니오 | — |  |
| `signed_quantity` | numeric(78,0) | 아니오 | — |  |
| `ledger_version` | bigint | 아니오 | `0` |  |
| `posted_at` | timestamp with time zone | 아니오 | `now()` |  |
| `entry_type` | text | 아니오 | — | UK |

## `broker.ledger_snapshots`

[DDL](../flyway/sql/V20261201133255__create_broker_snapshots_and_reconciliation.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | UK, PK |
| `security_id` | uuid | 아니오 | — | UK, FK |
| `block_hash` | text | 아니오 | — |  |
| `block_number` | bigint | 아니오 | — |  |
| `ledger_version` | bigint | 아니오 | `0` |  |
| `total_supply` | numeric(78,0) | 아니오 | — |  |
| `cumulative_burned` | numeric(78,0) | 아니오 | `0` |  |

## `broker.reconciliation_actions`

[DDL](../flyway/sql/V20261201133255__create_broker_snapshots_and_reconciliation.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | PK |
| `case_id` | uuid | 아니오 | — | FK |
| `actor_id` | bigint | 아니오 | — | FK |
| `action` | text | 아니오 | — |  |
| `reason` | text | 아니오 | — |  |
| `occurred_at` | timestamp with time zone | 아니오 | `now()` |  |

## `broker.reconciliation_cases`

[DDL](../flyway/sql/V20261201133255__create_broker_snapshots_and_reconciliation.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | PK |
| `operation_id` | uuid | 아니오 | — | FK |
| `snapshot_id` | uuid | 아니오 | — | FK |
| `status` | text | 아니오 | `'OPEN'::text` |  |
| `difference_code` | text | 아니오 | — |  |
| `mismatch_details` | jsonb | 아니오 | — |  |
| `resolved_at` | timestamp with time zone | 예 | — |  |

## `broker.snapshot_balances`

[DDL](../flyway/sql/V20261201133255__create_broker_snapshots_and_reconciliation.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `snapshot_id` | uuid | 아니오 | — | PK, FK |
| `account_id` | uuid | 아니오 | — | FK, PK |
| `chain_quantity` | numeric(78,0) | 아니오 | — |  |
| `ledger_quantity` | numeric(78,0) | 아니오 | — |  |
| `pending_db_delta` | numeric(78,0) | 아니오 | — |  |

## `broker.closeouts`

[DDL](../flyway/sql/V20261201133256__create_broker_distributions_and_closeouts.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | PK |
| `security_id` | uuid | 아니오 | — | FK, UK |
| `snapshot_id` | uuid | 예 | — | FK |
| `manifest_hash` | text | 예 | — |  |
| `approved_total` | numeric(78,0) | 예 | — |  |
| `status` | text | 아니오 | `'PREPARING'::text` |  |
| `completed_at` | timestamp with time zone | 예 | — |  |
| `ledger_status` | text | 아니오 | `'PENDING'::text` |  |

## `broker.distribution_lines`

[DDL](../flyway/sql/V20261201133256__create_broker_distributions_and_closeouts.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | PK |
| `round_id` | uuid | 아니오 | — | UK, FK |
| `account_id` | uuid | 아니오 | — | FK, UK |
| `eligible_quantity` | numeric(78,0) | 아니오 | — |  |
| `payable_amount` | numeric(19,0) | 아니오 | — |  |
| `status` | text | 아니오 | `'PENDING'::text` |  |

## `broker.distribution_payments`

[DDL](../flyway/sql/V20261201133256__create_broker_distributions_and_closeouts.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | PK |
| `line_id` | uuid | 아니오 | — | FK |
| `mock_payment_reference` | text | 예 | — |  |
| `paid_amount` | numeric(19,0) | 아니오 | `0` |  |
| `status` | text | 아니오 | `'PENDING'::text` |  |

## `broker.distribution_rounds`

[DDL](../flyway/sql/V20261201133256__create_broker_distributions_and_closeouts.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | PK |
| `security_id` | uuid | 아니오 | — | FK |
| `report_id` | uuid | 아니오 | — | FK |
| `snapshot_id` | uuid | 아니오 | — | FK |
| `record_at` | timestamp with time zone | 아니오 | — |  |
| `timezone` | text | 아니오 | — |  |
| `distributable_amount` | numeric(19,0) | 아니오 | — |  |
| `investor_share_bps` | integer | 아니오 | — |  |
| `status` | text | 아니오 | `'PENDING'::text` |  |
| `version` | bigint | 아니오 | `0` |  |

## `broker.payout_requests`

[DDL](../flyway/sql/V20261201133256__create_broker_distributions_and_closeouts.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | PK |
| `round_id` | uuid | 아니오 | — | FK, UK |
| `requested_by` | uuid | 아니오 | — |  |
| `status` | text | 아니오 | `'REQUESTED'::text` |  |

`requested_by`는 발행 기업 ID(UUID)다. Issuer 소유이므로 서비스 간 논리 참조로 유지한다.

## `broker.performance_reports`

[DDL](../flyway/sql/V20261201133256__create_broker_distributions_and_closeouts.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | PK |
| `external_project_id` | uuid | 아니오 | — |  |
| `period_start` | date | 아니오 | — |  |
| `period_end` | date | 아니오 | — |  |
| `review_status` | text | 아니오 | `'SUBMITTED'::text` |  |
| `summary` | text | 아니오 | — |  |
| `reason` | text | 예 | — |  |
| `submitted_at` | timestamp with time zone | 아니오 | — |  |

## `broker.redemption_manifest_lines`

[DDL](../flyway/sql/V20261201133256__create_broker_distributions_and_closeouts.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | PK |
| `closeout_id` | uuid | 아니오 | — | FK, UK |
| `account_id` | uuid | 아니오 | — | FK |
| `wallet_address` | text | 아니오 | — | UK |
| `quantity` | numeric(78,0) | 아니오 | — |  |

## `broker.report_document_refs`

[DDL](../flyway/sql/V20261201133256__create_broker_distributions_and_closeouts.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `report_id` | uuid | 아니오 | — | PK, FK |
| `external_document_id` | uuid | 아니오 | — | PK |
| `version` | integer | 아니오 | `0` |  |
| `object_ref` | text | 아니오 | — |  |
| `checksum` | text | 아니오 | — |  |
