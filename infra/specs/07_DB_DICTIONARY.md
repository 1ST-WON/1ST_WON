# DB 데이터 사전

첨부 v2와 #92 이후의 Flyway 변경을 반영한 DB 사전이다. 세 서비스의 인증·업무 테이블 84개를 포함한다. 시간대가 있는 시각은 UTC로 교환하며 금액과 좌수는 API에서 정수 문자열을 사용한다.

서비스 사이에는 논리 참조를 사용한다. `broker.payout_requests.requested_by`는 요청한 발행 기업의 UUID이며, `broker.sessions.user_id`와 실제 직원 참조는 bigint다. `broker.users.created_at`은 기존 행에서 NULL을 허용한다.

## Flyway 기본값 결정 (2026-12-02)

- **UUID** — 현재 `DEFAULT gen_random_uuid()`가 있는 PK는 이 설정을 유지한다. INSERT에서 `id`를 생략하면 DB가 생성하고, 서비스가 UUID를 명시하면 입력한 값을 저장한다.
- **금액** — 기존 금액 컬럼에 정의된 `NOT NULL DEFAULT 0`은 유지한다. 신규 금액 컬럼은 최초 행에서 0이 유효한 값인지 개별 판단한다. 예를 들어 현금 잔고의 확정액·예약액은 0으로 시작하지만, 체결 결제의 매수·매도 수수료는 계산 결과가 0원이어도 그 값을 명시 입력한다.
- **거래 시도 상태** — `broker.chain_attempts.submission_status`는 `NOT NULL DEFAULT 'CREATED'`다. 서명·제출·확정 결과는 후속 상태로 기록한다.

## P-01~39 업무 결정 근거

다음 표의 업무 기준은 서비스·API·상태 명세와 현행 DDL에서 확인했다. 오른쪽 열은 그 기준을 구현할 때의 권고 또는 추가 합의 사항이다.

| 정책 | 문서에서 확인한 업무 기준 | 프로젝트 적용 방향 |
|---|---|---|
| P-01~03 | 가입과 계좌 개설 요청(MTS-027)은 분리된다. 현행 계좌는 PENDING, 청약·거래 허용은 FALSE로 시작한다. 검증은 PENDING과 REJECTED를 구분한다. | A안 권고. Broker 접수 시 계좌를 만들고 검증 요청 시 검증 행을 만든다. 활성화할 때 필수 검증과 연결을 확인한다. |
| P-04~05 | 현금 잔고는 0으로 시작할 수 있고 데모 데이터는 별도로 공급한다. 회원 상태와 계좌 상태는 별도다. | 개설과 함께 0원 잔고를 만드는 A안을 권고한다. 비활성화 시 기존 미체결 주문의 자동 취소 여부는 별도 합의한다. 기체결 예약과 기존 권리를 보존한다. |
| P-06~08 | 사업 등록·증빙 첨부·심사 요청은 별도 API다. Broker 심사는 RECEIVED로 시작한다. SEC-011은 필수 공모 조건을 받는다. | A안 권고. 필수값을 갖춘 사업을 DRAFT로 등록하고, Broker 수신 시 심사를 접수하며, SEC-011에서 공모 행을 만든다. 미완성 입력의 별도 저장은 추가 요구가 있을 때 결정한다. |
| P-09~10 | 계약 버전마다 동의자·동의 시각을 기록할 수 있고 새 버전은 이전 버전을 대체한다. | A안 채택. 실제 동의 시 해당 버전을 갱신하고 조건 변경 시 새 버전을 만든다. 과거 동의본을 유지한다. |
| P-11~13 | 유효 청약 합계로 한도를 검사한다. 마감 후 배정하며 납입 행은 배정 명세를 참조한다. | A안 권고. 동시 접수를 직렬화해 청약 원본을 집계하고, 배정 실행 접수와 납입 대사 요청에서 각각 작업 행을 만든다. |
| P-14 | 모집 미달 시 받은 증거금 전액을 환불한다. 현행 납입 행에는 배정 명세가 필수다. | 확정. 실제 증거금 수납 건을 환불의 원천으로 사용한다. 배정 전 취소와 부분 환불을 수납 건별로 기록한다. |
| P-15~16 | 승인 공모당 업무 종목은 하나이며 SEC-042가 offeringId를 받는다. 실제 권리 확정에는 발행·계좌부 반영·대사가 필요하다. | A안 권고. 승인 공모로 업무 종목을 만들고 최초 발행 반영 시 대상 잔고를 생성한다. |
| P-17~20 | 주문은 RECEIVED로 시작하며 잔량은 주문량에서 체결량과 취소량을 뺀 값이다. 주문·체결 예약을 구분하며 결제는 체결당 한 건이다. | A안 권고. 접수 가능한 주문과 예약을 함께 생성하고 잔량은 계산한다. 체결 검증과 수수료 계산 뒤 결제 준비 행을 만들고, 실제 원화는 원장 확정 증빙 검증 후 반영한다. |
| P-21~22 | 미확정 체결 예약은 유지하고 DB 업무 확정과 함께 소진한다. 계산된 수수료 0원은 허용한다. | 실패 확정 후 자동 해제 권한은 추가 합의한다. 수수료는 A안대로 양쪽 계산값을 명시 입력한다. |
| P-23~25 | 대사는 같은 블록 해시와 대응 장부 버전을 사용한다. 현재 대사 사례에는 차이 코드가 필수다. | P-24 확정. 종목별로 업무 장부 버전을 발급한다. 0좌 잔고 행 유지와 불일치 사례 생성은 권고하며 정상 대사 이력 보존 수준은 별도 합의한다. |
| P-26~27 | 설명 불가 차이는 영향 계좌·종목의 후속 처리를 보류한다. 원본과 승인·조치 근거를 보존한다. | 영향 범위가 불명확하면 종목 전체를 제한하는 A안을 권고한다. P-27은 기재별 정정으로 확정했다. 승인과 반영은 별도의 불변 조치 행이며 한 승인에는 한 결과 기재만 연결한다. |
| P-28~29 | 전송 시도와 조회는 별개다. 커서는 마지막 처리 블록 번호와 해시를 저장하며 번호에 기본값이 없다. | A안 권고. 전송 재시도는 원 시도 이력에서 산출하고 커서가 없으면 배포 블록을 포함해 읽는다. 교체 거래의 집계 기준은 합의한다. |
| P-30~32 | 운영 체인은 Sepolia(11155111)이며 불일치 시 쓰기를 차단한다. UNKNOWN은 원 작업 키·해시·nonce로 추적한다. | P-31 확정. 시도 생성 전 실패와 복구·인계 이력은 단계 이벤트에 추가한다. 현재 오류·상태 변경과 이벤트 추가를 한 트랜잭션에서 처리한다. 전송 시도의 오류는 보존한다. 조회 간격과 인계 기준은 별도 합의한다. |
| P-33 | 실제 Sepolia 성공·거절·소멸 시연은 검수 대상이며 백엔드 통합 테스트 방식은 미정이다. | PR의 재현 가능한 실패 검증과 실제 Sepolia 검수를 나누는 A안을 팀 결정 안건으로 둔다. |
| P-34 | 전체 대상 좌수가 0이면 계산을 중단한다. | 확정. 회차의 기준 스냅샷을 보존하고 ZERO_ELIGIBLE_QUANTITY 사유로 보류한다. 담당자가 기준 시각·대상 범위·발행 상태를 확인한 뒤 재개 또는 종결 근거를 기록한다. 회차 상태 변경과 이력 저장은 한 트랜잭션으로 처리한다. P-37의 계산된 0원은 보류 대상에서 제외한다. |
| P-35~36 | 기준 시각의 대사 완료 잔고를 고정하고 이후 거래로 회차 권리를 변경하지 않는다. 현행 회차의 snapshot_id는 필수다. | 확정. 실적·재원 확인 후 기준 시각에 대응하는 스냅샷·계좌별 명세·분배 회차를 한 트랜잭션에서 저장한다. 실패하면 함께 롤백한다. 기존 필수 복합 FK로 동일 종목의 스냅샷을 참조한다. |
| P-37 | 개인 0원은 결과를 기록하고 지급 대상에서 제외한다. 전체 분배금 0원이면 현금 지급 없이 완료한다. | A안 채택. 개인 ZERO_AMOUNT 명세를 보존하고 양수 명세만 지급한다. 전원 0원이면 회차 지급 요청을 만들지 않는다. |
| P-38~39 | 종료 요청부터 미결 건을 추적하고 정산·소각·0좌 대사 후 확정한다. 소멸 이후에도 과거 이력을 보존한다. | A안 권고. 종료 요청 시 PREPARING 행을 만들고 최종 명세를 후속 연결한다. 최종 잔고 행은 0좌로 유지한다. |

근거 문서: [서비스 업무 기준](../../SERVICE.md), [업무 API](02_API_SPEC.md), [상태 전이](03_STATUS_CODE.md), [백엔드 테스트 기준](../../backend/AGENTS.md), [Flyway SQL](../flyway/sql). 블록체인 검수 근거는 제공된 bc_requirements.csv의 BC-00-01, BC-03-13, BC-03-15, BC-03-34, BC-03-53이다.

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

[생성 DDL](../flyway/sql/V20261201081756__create_mts_users_investors.sql) · [변경 DDL](../flyway/sql/V20261202040000__extend_mts_users_and_chain_operation_steps.sql)

역할은 INVESTOR, 상태는 ACTIVE·INACTIVE·SUSPENDED를 허용한다. 기존 계정의 이름과 가입 시각은 NULL로 보존하며 신규 가입 요청에서는 이름을 필수로 받는다.

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | bigint | 아니오 | `IDENTITY` | PK |
| `login_id` | text | 아니오 | — | UK |
| `role` | text | 아니오 | `'INVESTOR'` |  |
| `status` | text | 아니오 | `'ACTIVE'` |  |
| `password_hash` | text | 예 | — |  |
| `name` | text | 예 | — |  |
| `created_at` | timestamptz | 예 | `now()` |  |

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

권리 변동 확정 트랜잭션에서 해당 종목의 `ledger_version`을 `UPDATE ... SET ledger_version = ledger_version + 1 ... RETURNING ledger_version`으로 한 번 증가시킨다. 양쪽 기재와 변경된 잔고에는 같은 값을 사용한다. 중복 업무는 기존 확정 결과를 반환한다. 스냅샷에는 기준 블록에 대응하는 확정 버전을 명시한다. 기존 종목은 잔고·권리 기재·스냅샷의 최대 버전을 이어간다. [변경 DDL](../flyway/sql/V20261202033415__add_margin_receipts_refunds_and_security_ledger_version.sql)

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
| `ledger_version` | bigint | 아니오 | `0` | 종목별 최신 업무 버전 |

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

[생성 DDL](../flyway/sql/V20261201133248__create_broker_chain_operations.sql) · [변경 DDL](../flyway/sql/V20261202040000__extend_mts_users_and_chain_operation_steps.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | UK, PK |
| `operation_id` | uuid | 아니오 | — | UK, FK |
| `step_type` | text | 아니오 | — |  |
| `sequence` | integer | 아니오 | — | UK |
| `status` | text | 아니오 | `'PENDING'::text` |  |
| `failure_code` | text | 예 | — | 단계 실패 코드 |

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

## `broker.margin_receipts`

실제 증거금 수납 1건을 기록한다. 이전 수납 사실은 필요 증거금이나 납입 집계로 추정하지 않는다. 기존 수납 건을 이관할 때는 실제 수납 증빙과 기환불 내역을 함께 대조한다. [변경 DDL](../flyway/sql/V20261202033415__add_margin_receipts_refunds_and_security_ledger_version.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | PK |
| `subscription_id` | uuid | 아니오 | — | FK |
| `receipt_reference` | text | 아니오 | — | UK, 재처리 시 같은 수납 참조값 사용 |
| `received_amount` | numeric(19,0) | 아니오 | — | 실제 수납액, 양수 |
| `refunded_amount` | numeric(19,0) | 아니오 | `0` | 확정 환불 누계 |
| `received_at` | timestamp with time zone | 아니오 | — | 실제 수납 시각 |

## `broker.margin_refunds`

배정 전에도 수납 건별 환불을 기록한다. 환불 행 추가와 누계 갱신은 함께 커밋한다. 부분·동시 환불 합계는 수납액 이하로 제한한다. 배정 후 납입·대사의 환불 집계와 수납 건별 환불 원본을 중복 합산하지 않는다. [변경 DDL](../flyway/sql/V20261202033415__add_margin_receipts_refunds_and_security_ledger_version.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | PK |
| `receipt_id` | uuid | 아니오 | — | FK |
| `refund_reference` | text | 아니오 | — | UK, 재처리 시 같은 환불 참조값 사용 |
| `amount` | numeric(19,0) | 아니오 | — | 실제 환불액, 양수 |
| `refunded_at` | timestamp with time zone | 아니오 | — | 실제 환불 시각 |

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

일반 기재는 (operation_id, account_id, entry_type) 조합이 유일하다. 기재별 정정은 CORRECTION 유형으로 같은 원 업무에 부호 있는 수량을 추가한다. 근거가 되는 실제 거래 해시·로그를 기록하고 종목의 새 장부 버전을 사용한다. 승인에 대응하는 반영 조치와 정정 기재는 같은 트랜잭션에서 커밋한다. 결과 기재와 승인 조치는 각각 한 번만 연결할 수 있다.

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
| `ledger_version` | bigint | 아니오 | — | 종목별 업무 버전 명시 |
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
| `ledger_version` | bigint | 아니오 | — | 기준 블록에 대응하는 업무 버전 명시 |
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
| `original_entry_id` | uuid | 예 | — | 승인 대상 원 기재 FK |
| `approved_delta` | numeric(78,0) | 예 | — | 승인한 부호 있는 정정 수량, 0 제외 |
| `approval_id` | uuid | 예 | — | 반영 시 동일 사례의 승인 조치 FK, UK |
| `result_entry_id` | uuid | 예 | — | 반영한 새 원장 기재 FK, UK |

CORRECTION_APPROVED에는 원 기재와 승인량, CORRECTION_APPLIED에는 승인과 결과 기재를 기록한다. actor_id와 reason은 각 조치의 담당자와 근거다. 결과는 같은 계좌·종목, 승인 수량, 원본보다 높은 장부 버전이어야 한다. [변경 DDL](../flyway/sql/V20261202050516__record_reconciliation_step_and_distribution_history.sql)

## `broker.chain_operation_step_events`

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키·제약 |
|---|---|---|---|---|
| id | uuid | 아니오 | gen_random_uuid() | PK |
| step_id | uuid | 아니오 | — | 단계 FK |
| event_type | text | 아니오 | — | FAILED / RECOVERED / HANDED_OFF |
| failure_code | text | 조건부 | — | FAILED에서만 필수 |
| actor_id | bigint | 예 | — | Broker 직원 FK, 인계 시 필수 |
| occurred_at | timestamptz | 아니오 | clock_timestamp() | 발생 시각 |

복구 후 현재 단계 오류는 해제해도 기존 이벤트는 보존한다. 앱 계정은 조회·추가만 가능하다. 동일 이벤트 저장 재시도에는 같은 id를 사용한다.

## `broker.distribution_round_holds`

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키·제약 |
|---|---|---|---|---|
| id | uuid | 아니오 | gen_random_uuid() | PK |
| round_id | uuid | 아니오 | — | 분배 회차 FK, 미해결 건은 회차별 최대 한 건 |
| reason_code | text | 아니오 | — | 보류 사유 |
| held_at | timestamptz | 아니오 | clock_timestamp() | 보류 시각 |
| resolved_at | timestamptz | 예 | — | 처리 시각 ≥ 보류 시각 |
| resolved_by | bigint | 예 | — | 처리 직원 FK |
| resolution | text | 예 | — | RESUMED / CLOSED |
| resolution_reason | text | 예 | — | 재개·종결 근거 |

네 처리 필드는 함께 기록한다. 처리된 행은 변경하지 않으며 재보류는 새 행을 추가한다. 기준 스냅샷은 회차의 snapshot_id를 사용한다.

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
