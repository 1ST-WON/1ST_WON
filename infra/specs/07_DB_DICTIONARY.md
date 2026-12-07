# DB 데이터 사전

첨부 v2와 #92 이후의 Flyway 변경을 반영한 DB 사전이다. 세 서비스의 인증·업무 테이블 85개를 포함한다. 시간대가 있는 시각은 UTC로 교환하며 금액과 좌수는 API에서 정수 문자열을 사용한다.

서비스 사이에는 논리 참조를 사용한다. `broker.payout_requests.requested_by`는 요청한 발행 기업의 UUID이며, `broker.sessions.user_id`와 실제 직원 참조는 bigint다. `broker.users.created_at`은 기존 행에서 NULL을 허용한다.

## Flyway 기본값 결정 (2026-12-02)

- **UUID** — 현재 `DEFAULT gen_random_uuid()`가 있는 PK는 이 설정을 유지한다. INSERT에서 `id`를 생략하면 DB가 생성하고, 서비스가 UUID를 명시하면 입력한 값을 저장한다.
- **금액** — 기존 금액 컬럼에 정의된 `NOT NULL DEFAULT 0`은 유지한다. 신규 금액 컬럼은 최초 행에서 0이 유효한 값인지 개별 판단한다. 예를 들어 현금 잔고의 확정액·예약액은 0으로 시작하지만, 체결 결제의 매수·매도 수수료는 계산 결과가 0원이어도 그 값을 명시 입력한다.
- **거래 시도 상태** — `broker.chain_attempts.submission_status`는 `NOT NULL DEFAULT 'CREATED'`다. 서명·제출·확정 결과는 후속 상태로 기록한다.

## P-01~39 업무 결정 근거

아래 39개 업무 정책은 모두 A안으로 확정했다. 적용 시점·동시성·권한 확인은 서비스의 구현 책임이며, 정책 확정과 구현 완료는 별도로 검증한다.

| 정책 | 확정한 동작 |
|---|---|
| P-01 | Broker가 요청을 수락하면서 PENDING 계좌를 한 번 생성하고 그 ID를 반환한다. 현재 응답 계약과 맞는다. |
| P-02 | 필수 검증과 계좌 연결이 모두 충족되면 서비스가 ACTIVE로 전환한다. 거래 시점에도 검증 유효성을 다시 확인한다. |
| P-03 | 검증 요청 시 PENDING 행을 만든다. 행 없음은 미신청, REJECTED는 실제 거절로 조회한다. |
| P-04 | 계좌 개설과 함께 확정액·예약액 0원의 잔고 행을 생성한다. 시연 예수금은 별도 입력한다. |
| P-05 | 신규 주문·청약을 막고 미체결 잔량은 취소 확인 후 해제한다. 기체결 예약, 보유 권리, 분배·정산은 유지한다. |
| P-06 | 현재 필수값을 갖춰 CEO-002 호출 시 DRAFT를 생성한다. 기존 DDL을 유지한다. |
| P-07 | Broker는 요청 이벤트를 받을 때 Issuer가 만든 reviewId로 RECEIVED 심사와 증빙을 한 번 저장한다. 목록·상세는 상태를 변경하지 않는다. #158의 심사 흐름은 별도 착수 없이 진행한다. |
| P-08 | 필수 조건이 갖춰진 SEC-011에서 공모 행을 만들고 신고·게시 전 상태를 DRAFT로 둔다. |
| P-09 | CEO-011은 동의 편지(`CONTRACT_ACCEPTED`)만 저장하고 202를 준다. Broker가 그 편지를 반영할 때 해당 버전이 PROPOSED이고 version이 같으면 accepted_by, accepted_at, ACCEPTED를 함께 기록한다. |
| P-10 | 변경 시 새 버전을 추가하고 서비스에서 동의 완료본의 조건 수정을 차단한다. |
| P-11 | 청약 원본을 합산한다. 동일 투자자·공모의 동시 접수를 직렬화해 둘 다 한도를 통과하는 일을 막는다. |
| P-12 | 실행 접수 시 PENDING 실행 행을 만들고 계산 성공 시 명세와 확정 상태를 함께 기록한다. |
| P-13 | 납입 대사 요청 시 대상 명세별 PENDING 행을 만들고 실제 충당액·환불액을 반영한다. |
| P-14 | 실제 증거금 수납 건을 환불 원천으로 사용한다. 배정 전에도 부분·전액 환불을 기록하고 중복 및 누적 초과 환불을 차단한다. |
| P-15 | 승인된 공모를 참조해 SEC-042 호출 시 업무 종목을 PREPARING·NOT_OPEN으로 만든다. |
| P-16 | 최초 발행을 계좌부에 반영할 때 대상 계좌의 잔고 행과 발행 기재를 함께 생성하고 대사 결과로 확정한다. |
| P-17 | 접수 가능한 주문만 RECEIVED로 저장한다. 접수 전 거절은 주문 ID 없이 요청 결과에 기록한다. |
| P-18 | 미체결 잔량은 조회 시 quantity - filled_quantity - canceled_quantity로 계산한다. |
| P-19 | 주문과 주문 예약을 한 트랜잭션에서 생성하고 커밋 후 거래소로 전달한다. |
| P-20 | 양 주문·잔량·재원 검증 및 수수료 계산 후, 권리이전 요청 전에 결제 행을 만든다. |
| P-21 | 실행되지 않았거나 최종 실패가 확인되고 재처리도 종료된 체결만 자동 해제한다. 원장 성공·DB 실패는 예약을 유지하고 DB만 복구한다. |
| P-22 | 매수·매도 수수료는 계산 결과를 각각 명시 입력한다. 계산 결과가 0원인 경우도 포함한다. |
| P-23 | 계좌·종목 행을 0좌로 유지한다. 재매수 시 같은 행과 버전을 이어간다. |
| P-24 | 종목별 업무 버전을 발급해 한 업무의 양쪽 기재와 스냅샷이 같은 기준을 참조하게 한다. 기재·스냅샷은 버전 명시 입력, 기술 잠금은 별도 관리한다. |
| P-25 | 정상 대사는 스냅샷·업무 결과로 증명하고, 불일치 때만 사례를 생성해 조치 이력을 연결한다. |
| P-26 | 특정 계좌로 원인이 좁혀지면 그 종목의 해당 계좌를 제한한다. 공급량 차이 또는 영향 범위 불명이면 종목 전체를 제한한다. |
| P-27 | 기재별 정정. 원 기재·승인 수량과 승인자를 보존하고 승인 하나에 같은 계좌·종목의 새 정정 기재 하나를 연결한다. |
| P-28 | 같은 작업·단계의 전송 시도 이력에서 최초 시도를 제외하고 산출한다. 서명 전 거절·동일 nonce 교체를 집계에 포함할지 명시한다. |
| P-29 | 커서가 없으면 배포 블록을 포함해 조회하고 처리 성공 뒤 마지막 처리 블록·해시를 저장한다. |
| P-30 | DB에 실제 체인 ID를 명시 입력하고 커서에는 양수만 허용한다. 애플리케이션에서 설정값·RPC 응답·배포 기록을 대조한다. |
| P-31 | 실패한 시도의 오류를 보존한다. 시도 생성 전 실패·복구·인계는 단계 이벤트에 추가하고 현재 상태·오류 변경과 함께 커밋한다. |
| P-32 | 지수 백오프와 최대 간격을 설정하고 일정 시간 뒤 담당자에게 인계한다. 인계 후에도 같은 작업을 저빈도로 추적한다. |
| P-33 | PR에서는 재현 가능한 RPC 응답과 PostgreSQL로 실패 경로를 검증하고, 별도 승인 실행에서 실제 Sepolia 시나리오를 검수한다. |
| P-34 | 대상 좌수 합계가 0이면 ZERO_ELIGIBLE_QUANTITY로 회차를 보류한다. 스냅샷을 보존하고 담당자가 기준 시각·대상·발행 상태 확인 후 재개·종결 근거를 남긴다. |
| P-35 | 실적 승인·재원 확인 후 SEC-031에서 스냅샷·계좌별 명세·분배 회차를 한 트랜잭션에 저장하고 실패 시 함께 롤백한다. |
| P-36 | 회차 생성 시 해당 기준 시각까지 확정된 장부 버전·블록 해시로 스냅샷을 고정한다. 실제 생성 시각은 별도 기록한다. |
| P-37 | 개인 0원은 ZERO_AMOUNT 명세만 남긴다. 혼합 회차는 양수 명세만 지급하고 전원 0원이면 지급 요청 없이 회차를 완료한다. |
| P-38 | 요청 시 종료 행을 만들고 미결 해소 후 확정 스냅샷·명세를 연결한다. 최종 정산 근거는 해당 종료 작업에서 조회한다. |
| P-39 | 최종 잔고 행을 0좌로 유지하고 소각 기재·최종 스냅샷·대사 결과를 보존한다. P-23과 같은 정책을 쓸 수 있다. |

### Flyway 대조 결과

- P-36은 ledger_snapshots.created_at에 신규 스냅샷의 저장 시각을 기록한다. distribution_rounds.record_at은 권리 기준 시각이다. 기존 스냅샷은 생성 시각을 NULL로 보존한다.
- P-30은 chain_poll_cursors.chain_id에 양수 제약을 적용한다. 기존 커서도 제약 검사를 통과해야 한다. 설정·RPC·배포 기록 대조는 서비스에서 처리한다. [P-30·36 변경 DDL](../flyway/sql/V20261202063935__record_snapshot_creation_and_validate_cursor_chain.sql)
- P-17은 인증 주체·멱등 키가 있는 요청의 거절 응답을 broker.idempotency_records에 저장할 수 있다. 키가 없는 요청까지 영속 감사할 경우 별도 저장 경로가 필요하다. P-29는 신뢰할 수 있는 배포 블록 정보 또는 배포 트랜잭션 영수증을 사용한다. P-32는 단계 인계 이벤트를 재사용하고 백오프·저빈도 추적을 작업자 설정으로 관리한다. 정확한 다음 실행 시각까지 재시작 후 복원해야 한다면 스케줄 저장소가 필요하다.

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

Broker는 이 테이블에 Refresh Token의 SHA-256 해시와 최초 만료 시각을 저장한다. 갱신은 기존 해시를 새 해시로 교체하고, 로그아웃은 상태를 `REVOKED`로 바꾼다.

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | PK |
| `user_id` | bigint | 아니오 | — | FK |
| `token_hash` | text | 아니오 | — | UK |
| `status` | text | 아니오 | `'ACTIVE'::text` |  |
| `expires_at` | timestamp with time zone | 아니오 | — |  |
| `created_at` | timestamp with time zone | 아니오 | `now()` |  |

## `issuer.sessions`

[DDL](../flyway/sql/V20261201133239__extend_service_accounts.sql) · [상태 값 확장](../flyway/sql/V20261206153541__allow_rotated_issuer_sessions.sql)

Issuer는 이 테이블에 Refresh Token의 SHA-256 해시(소문자 16진수 64자)와 최초 로그인 기준 만료 시각을 저장한다. 원문은 저장하지 않는다. 갱신(CEO-043)은 쓴 행을 `ROTATED`로 바꾸고 같은 `expires_at`의 새 `ACTIVE` 행을 만든다. `ROTATED` 해시가 다시 오면(재사용) 그 사용자의 `ACTIVE` 행을 모두 `REVOKED`로 바꾼다. 로그아웃은 그 행을 `REVOKED`로, 비활성 사용자의 갱신 시도는 그 사용자의 `ACTIVE` 행을 모두 `REVOKED`로 바꾼다.

- `status`: `ACTIVE`, `ROTATED`, `REVOKED`, `EXPIRED`(CHECK `sessions_status_check`). `EXPIRED`는 지금 쓰지 않고 만료는 `expires_at`으로 판단한다.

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

[기업 등록 결정 전달 변경 DDL](../flyway/sql/V20261204071043__add_broker_company_registration_decisions.sql)

기업 등록 결정 전달에서 `attempt_count`, `next_attempt_at`, `last_error_code`, `delivery_order`를 사용한다. 상태는 PENDING·DELIVERED·FAILED다.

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

## `broker.company_registration_decisions`

[생성 DDL](../flyway/sql/V20261204071043__add_broker_company_registration_decisions.sql)

기업 등록 요청별 승인·반려 접수 기록이다. 기본 키는 `(company_id, requested_at)`이며 `decision`, `reason`, `decided_at`, `decided_by`를 기록한다. `decided_by`는 Broker 직원 FK다. Issuer의 기업 상태 원본과는 내부 연동으로 연결한다.

## `broker.company_registration_requests`

[생성 DDL](../flyway/sql/V20261204073749__add_broker_company_registration_inbox.sql)

`company_id`(uuid, PK)와 `requested_at`(timestamptz)을 보관한다. Issuer의 `COMPANY_REGISTRATION_REQUESTED`를 처리할 때 같은 기업의 이전 요청보다 시각이 새로울 경우에만 갱신한다. `broker.integration_inboxes` 기록과 같은 트랜잭션에서 저장한다.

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

[생성 DDL](../flyway/sql/V20261201133242__create_service_integration_tables.sql) · [변경 DDL](../flyway/sql/V20261204011850__add_issuer_outbox_retry_shedlock_and_current_review.sql)

Broker로 보낼 편지(ADR-93)다. `status`는 PENDING·DELIVERED·FAILED다. `attempt_count`는 보낸 횟수(성공 포함), `next_attempt_at`은 다음에 보낼 수 있는 시각(DB 시각), `last_error_code`는 마지막 실패 코드(`HTTP_503`, `IO_HttpTimeoutException` 등. 응답 원문·토큰은 넣지 않는다)다. 성공하면 DELIVERED와 `delivered_at`을 함께 기록하고, 10회째 일시 장애나 다시 보내도 같은 실패(400·401·403 등)면 FAILED로 보관한다. `delivery_order`는 저장 순서를 정하는 자동 증가 번호(GENERATED ALWAYS AS IDENTITY)로, 전달 순서와 "같은 aggregate의 앞 편지" 판정에 쓴다. 옛 버전 앱의 INSERT처럼 이 컬럼을 빼도 번호가 붙고, 직접 값을 넣을 수는 없다. 보낼 PENDING 행은 부분 인덱스 `ix_integration_outboxes_pending`(aggregate_id, delivery_order)으로 찾는다.

전달기 시간 관계(시작 때 검사, 모든 값 0 초과): `lock-at-most > batch-time-limit + connect + read + db-timeout × 2(조회 1 + 결과 기록 1) + lock-margin`. 전달기의 조회·결과 기록은 트랜잭션마다 `SET LOCAL lock_timeout`·`statement_timeout`을 db-timeout으로 건다.

FAILED 재처리 절차: 원인(토큰·Broker 경로 등)을 고친 뒤 대상 행을 PENDING으로 되돌리면서 `attempt_count = 0`, `next_attempt_at = now()`, `last_error_code = NULL`로 함께 초기화한다. `attempt_count`를 그대로 두면 다음 실패 한 번에 다시 FAILED가 된다. `delivered_at`은 NULL 그대로다.
```text
UPDATE issuer.integration_outboxes
SET status = 'PENDING', attempt_count = 0, next_attempt_at = now(), last_error_code = NULL
WHERE status = 'FAILED' AND id = :id;
```

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | PK |
| `event_type` | text | 아니오 | — |  |
| `aggregate_id` | text | 아니오 | — |  |
| `payload` | jsonb | 아니오 | — |  |
| `status` | text | 아니오 | `'PENDING'::text` |  |
| `created_at` | timestamp with time zone | 아니오 | `now()` |  |
| `delivered_at` | timestamp with time zone | 예 | — |  |
| `attempt_count` | integer | 아니오 | `0` |  |
| `next_attempt_at` | timestamp with time zone | 아니오 | `now()` |  |
| `last_error_code` | text | 예 | — |  |
| `delivery_order` | bigint | 아니오 | identity(ALWAYS) |  |

## `issuer.shedlock`

[DDL](../flyway/sql/V20261204011850__add_issuer_outbox_retry_shedlock_and_current_review.sql)

Issuer 전달기(`issuer-outbox-relay`)를 서버 한 곳에서만 실행하는 잠금이다. 구조는 `broker.shedlock`과 같다.

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `name` | character varying(64) | 아니오 | — | PK |
| `lock_until` | timestamp without time zone | 아니오 | — |  |
| `locked_at` | timestamp without time zone | 아니오 | — |  |
| `locked_by` | character varying(255) | 아니오 | — |  |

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

[생성 DDL](../flyway/sql/V20261201133243__create_issuer_companies_and_projects.sql) · [변경 DDL](../flyway/sql/V20261203103310__add_issuer_review_and_created_at_columns.sql)

`review_reason`은 심사 결과 사유(반려 사유 등)이고 결과가 없으면 NULL이다. `status_changed_at`은 `status`가 마지막으로 바뀐 시각이다. 재신청과 Broker 결정 반영은 잠근 행에서 GREATEST(지금, 이전 값 + 1마이크로초)로 기록해 늘 늘어난다. ADR-92 마이그레이션 전에 있던 기업은 실제 시각을 알 수 없어 마이그레이션 실행 시각(모든 기존 행이 같은 값)으로 채웠다. 기존 계정의 가입 시각을 NULL로 둔 `broker.users`·`mts.users`와 다른 결정이다.

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | PK |
| `business_number` | text | 아니오 | — | UK |
| `name` | text | 아니오 | — |  |
| `status` | text | 아니오 | `'PENDING'::text` |  |
| `review_reason` | text | 예 | — |  |
| `status_changed_at` | timestamp with time zone | 아니오 | `now()` |  |
| `representative_name` | text | 예 | — |  |
| `manager_name` | text | 예 | — |  |
| `manager_phone` | text | 예 | — |  |
| `registration_requested_at` | timestamp with time zone | 예 | — |  |

`representative_name`·`manager_name`·`manager_phone`은 기업 담당자 정보(개인정보)다. 새 등록 요청에서는 앱이 필수로 받고, 기존 행 때문에 DB는 NULL을 허용한다. 이벤트·블록체인·로그에 쓰지 않는다. `registration_requested_at`은 마지막 승인 요청(등록·재신청) 시각이며 승인·반려 후에도 유지한다. 기존 PENDING 행은 `status_changed_at`으로 채우고 그 밖의 기존 행은 NULL이다. [변경 DDL](../flyway/sql/V20261207072528__add_company_contact_and_registration_requested_at.sql)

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

## `issuer.payout_requests`

[DDL](../flyway/sql/V20261205140321__add_issuer_project_issuance_links.sql)

분배 지급 요청(CEO-024) 기록이다. 같은 회차·같은 버전의 요청을 한 번만 보내려고 `(round_id, expected_version)`에 UNIQUE를 둔다(다른 멱등 키·다른 멤버도 막는다). `payout_request_id`는 Issuer가 만들어 Broker `payout_requests.id`로 그대로 쓰는 값, `round_id`는 Broker `distribution_rounds.id` 논리 참조다(FK 없음). 저장은 멱등 기록·편지와 한 트랜잭션이다.

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `payout_request_id` | uuid | 아니오 | — | PK |
| `round_id` | uuid | 아니오 | — | UNIQUE(round_id, expected_version) |
| `expected_version` | bigint | 아니오 | — | UNIQUE(round_id, expected_version) |
| `project_id` | uuid | 아니오 | — | FK |
| `created_at` | timestamp with time zone | 아니오 | `now()` |  |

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

[생성 DDL](../flyway/sql/V20261201133243__create_issuer_companies_and_projects.sql) · [변경 DDL](../flyway/sql/V20261203103310__add_issuer_review_and_created_at_columns.sql) · [변경 DDL](../flyway/sql/V20261204011850__add_issuer_outbox_retry_shedlock_and_current_review.sql) · [변경 DDL](../flyway/sql/V20261205140321__add_issuer_project_issuance_links.sql)

`created_at`은 사업 등록 시각이다. ADR-92 마이그레이션 전에 있던 사업은 마이그레이션 실행 시각(모든 기존 행이 같은 값)으로 채웠으므로, 이 값으로 정렬할 때는 `id`를 함께 쓴다. `current_review_id`는 지금 진행 중인 심사의 ID로, 심사 요청(CEO-006) 때 Issuer가 만들어 Broker 편지에 싣는다. Broker 심사 결과 편지는 이 값과 같을 때만 반영한다. 심사를 요청한 적이 없으면 NULL이다. `current_review_sequence`는 지금 심사에서 마지막으로 반영한 Broker 결과 순번(`sequence`)이고, 새 심사 ID가 생기면 0이다. 이보다 크지 않은 순번의 결과는 반영하지 않는다(0 이상 CHECK). `issuance_application_id`는 발행 신청(CEO-009) 때 Issuer가 만든 신청 ID로 Broker `issuance_applications.id`와 같은 값을 쓰는 논리 참조다(UNIQUE, 반려·취소 반영 후 새 ID로 재신청 가능). `offering_id`·`security_id`는 Broker 연결 통보(`PROJECT_OFFERING_LINKED`·`PROJECT_SECURITY_ISSUED`)로 처음 받은 값을 저장하는 Broker `offerings.id`·`securities.id` 논리 참조이며, 순서와 무관하게 각각 독립 저장하고 다른 값으로 덮어쓰지 않는다.

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | PK |
| `company_id` | uuid | 아니오 | — | FK |
| `name` | text | 아니오 | — |  |
| `summary` | text | 아니오 | — |  |
| `funding_purpose` | text | 아니오 | — |  |
| `business_cost` | numeric(19,0) | 아니오 | — |  |
| `status` | text | 아니오 | `'DRAFT'::text` |  |
| `created_at` | timestamp with time zone | 아니오 | `now()` |  |
| `current_review_id` | uuid | 예 | — |  |
| `current_review_sequence` | bigint | 아니오 | `0` |  |
| `issuance_application_id` | uuid | 예 | — | UNIQUE |
| `offering_id` | uuid | 예 | — |  |
| `security_id` | uuid | 예 | — |  |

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

`terms`는 SEC-010으로 제시한 선택 계약 본문(TEXT)이며 `terms_ref`는 기존 문서 참조를 저장한다. 새 제안은 같은 신청의 `investment_contract_documents.id`를 `contract_document_id`에 연결한다. 기존 버전은 이 연결이 NULL일 수 있다. [결정 이력 DDL](../flyway/sql/V20261205053800__add_broker_issuance_application_decisions.sql) · [계약 PDF DDL](../flyway/sql/V20261206145651__add_broker_investment_contract_documents.sql)

### `broker.investment_contract_documents`

계약 제안에 사용할 PDF의 참조다. `id`는 UUID PK이며 `application_id`는 발행 신청 FK다. `object_ref`는 Broker 객체 저장소의 고유 키다. 계약 버전이 같은 신청의 PDF만 가리키도록 `(application_id, id)`로 연결한다.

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
| `terms` | text | 예 |  | 계약 조건 본문 |
| `rejected_by` | bigint | 예 |  | 거절한 Issuer 사용자 ID |
| `rejected_at` | timestamptz | 예 |  | 거절 시각 |
| `rejection_reason` | varchar(500) | 예 |  | 선택 거절 사유 |

`status` CHECK는 PROPOSED·ACCEPTED·SUPERSEDED·REJECTED다. REJECTED에는 거절 사용자 ID와 시각이 필요하다. [변경 DDL](../flyway/sql/V20261205140322__add_broker_contract_outcomes.sql)

## `broker.issuance_applications`

[DDL](../flyway/sql/V20261201133245__create_broker_reviews_and_offerings.sql) · [결정 이력 DDL](../flyway/sql/V20261205053800__add_broker_issuance_application_decisions.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | PK |
| `review_id` | uuid | 아니오 | — | FK |
| `desired_quantity` | numeric(78,0) | 아니오 | — |  |
| `desired_unit_price` | numeric(19,0) | 아니오 | — |  |
| `status` | text | 아니오 | `'SUBMITTED'::text` |  |
| `requested_at` | timestamptz | 예(기존 행) | — | Issuer 접수 이벤트 시각 |
| `decided_at` | timestamptz | 예 | — | Broker 결정 시각 |
| `decided_by` | bigint | 예 | — | FK |
| `decision_reason` | text | 예 | — | 승인·반려 사유 |
| `desired_opens_at` | timestamptz | 예 | — | 공모 희망 시작 시각 |
| `desired_closes_at` | timestamptz | 예 | — | 공모 희망 종료 시각 |
| `desired_min_success_rate_bps` | integer | 예 | — | 희망 최소 성립 비율, 1~10000 bps |
| `application_reason` | text | 예 | — | 앞뒤 공백을 제거한 신청 사유 |
| `created_at` | timestamp with time zone | 아니오 | `now()` |  |

`created_at`은 신청 행을 만든 시각이다([DDL](../flyway/sql/V20261205075445__add_broker_issuance_application_created_at.sql)). 사업의 현재 계약을 고를 때 가장 최근 신청(created_at 내림차순, 같으면 id)을 쓴다. 마이그레이션 전 행은 마이그레이션 실행 시각으로 모두 같아 id 순이다.

`status` CHECK는 SUBMITTED·UNDER_REVIEW·APPROVED·REJECTED·CANCELLED다. 계약 거절로 취소해도 기존 Broker 승인 이력은 보존한다. [변경 DDL](../flyway/sql/V20261205140322__add_broker_contract_outcomes.sql)

희망 조건 네 컬럼은 이전 이벤트와의 호환을 위해 함께 채우거나 모두 NULL로 둔다. 실제 공모 조건은 공모 테이블에 별도로 저장한다. [희망 조건 DDL](../flyway/sql/V20261206122026__add_broker_issuance_application_preferences.sql)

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

[DDL](../flyway/sql/V20261201133245__create_broker_reviews_and_offerings.sql) · [접수 정보 DDL](../flyway/sql/V20261205032029__add_broker_project_review_intake_metadata.sql) · [반영 대기 결정 DDL](../flyway/sql/V20261205063935__add_broker_project_review_pending_status.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | PK |
| `external_project_id` | uuid | 아니오 | — |  |
| `company_id` | uuid | 예(기존 행) | — | Issuer 기업 ID |
| `received_at` | timestamp with time zone | 예(기존 행) | — | 접수 이벤트 시각 |
| `status_sequence` | bigint | 아니오 | `0` | Issuer로 보내는 상태 변경 순번. 같은 심사 재접수 시 유지 |
| `pending_status` | text | 예 | — | 직원이 접수했지만 Issuer에 아직 반영되지 않은 결정(SUPPLEMENT_REQUIRED·APPROVED·REJECTED). 반영되면 `status`로 옮기고 비운다 |
| `status` | text | 아니오 | `'RECEIVED'::text` |  |

## `broker.review_actions`

[DDL](../flyway/sql/V20261201133245__create_broker_reviews_and_offerings.sql) · [보완 요청 DDL](../flyway/sql/V20261205034409__add_broker_project_review_supplements.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | PK |
| `review_id` | uuid | 아니오 | — | FK |
| `staff_id` | bigint | 아니오 | — | FK |
| `action_type` | text | 아니오 | — |  |
| `reason` | text | 예 | — |  |
| `missing_document_types` | jsonb | 예 | — | 보완에 필요한 증빙 종류 배열 |
| `occurred_at` | timestamp with time zone | 아니오 | `now()` |  |

## `broker.review_document_refs`

[DDL](../flyway/sql/V20261201133245__create_broker_reviews_and_offerings.sql) · [접수 정보 DDL](../flyway/sql/V20261205032029__add_broker_project_review_intake_metadata.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `review_id` | uuid | 아니오 | — | PK, FK |
| `external_document_id` | uuid | 아니오 | — | PK |
| `document_type` | text | 예(기존 행) | — | 증빙 종류 |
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

[DDL](../flyway/sql/V20261201133247__create_broker_investors_and_accounts.sql) · [투자자 ID 유일성 제약](../flyway/sql/V20261204080840__enforce_single_securities_account_per_investor.sql)

`uk_securities_accounts_investor_id`는 폐쇄 계좌를 포함해 투자자당 계좌를 최대 1개로 제한한다.

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | PK |
| `investor_id` | uuid | 아니오 | — | FK, UK |
| `institution_id` | uuid | 아니오 | — | FK |
| `status` | text | 아니오 | `'PENDING'::text` |  |
| `subscription_enabled` | boolean | 아니오 | `false` |  |
| `trading_enabled` | boolean | 아니오 | `false` |  |
| `demo_activation_due_at` | timestamp with time zone | 예 | — | 시연 설정을 켜고 신규 개설한 계좌의 전환 예정 시각 |

## `broker.account_pins`

[DDL](../flyway/sql/V20261206182301__broker_account_pins.sql)

기존 계좌는 최초 등록까지 행이 없다. 해시에는 서버 키로 보호한 입력에 대한 BCrypt 결과를 저장한다.

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `account_id` | uuid | 아니오 | — | PK, FK |
| `pin_hash` | text | 아니오 | — | |
| `failed_attempts` | smallint | 아니오 | 0 | |
| `locked_until` | timestamp with time zone | 예 | — | |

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
| `step_type` | text | 아니오 | — | [거래 제어 단계 추가](../flyway/sql/V20261204014017__add_chain_control_phases.sql) |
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
| `phase` | text | 아니오 | `'VALIDATE'::text` | [거래 제어 단계 추가](../flyway/sql/V20261204014017__add_chain_control_phases.sql) |
| `chain_id` | bigint | 아니오 | — | UK |
| `created_at` | timestamp with time zone | 아니오 | `now()` |  |
| `updated_at` | timestamp with time zone | 아니오 | `now()` |  |
| `failure_code` | text | 예 | — |  |
| `completed_at` | timestamp with time zone | 예 | — |  |

## `broker.chain_registration_requests`

[DDL](../flyway/sql/V20261203093001__create_broker_chain_registration_requests.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 키·의미 |
|---|---|---|---|
| `operation_id` | uuid | 아니오 | PK, 체인 검증 작업 FK |
| `registration_id` | uuid | 아니오 | UK, 대표 Token 등록 행 FK |
| `factory_salt` | text | 아니오 | 접수한 Factory salt |
| `token_address` | text | 아니오 | 소문자 토큰 주소 |
| `contract_addresses` | jsonb | 아니오 | 컨트랙트 종류를 키로 하는 소문자 주소 객체 |
| `creation_tx_hash` | text | 아니오 | 생성 거래 해시 |
| `setup_tx_hashes` | jsonb | 아니오 | 설정 거래 해시 배열, 빈 배열 허용 |

이 테이블은 SEC-043에서 받은 공개 배포 정보를 보존한다. Broker DB 계정은 추가·조회할 수 있다. 검증 결과 및 오류는 기존 컨트랙트 등록·역할·작업 테이블에서 관리한다.


## `broker.chain_poll_cursors`

[DDL](../flyway/sql/V20261201133248__create_broker_chain_operations.sql)

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `chain_id` | bigint | 아니오 | — | PK, CHECK (> 0) |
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

권리 이전 대사는 확정 블록에 대응하는 장부 버전이 확보되면 스냅샷과 계좌별 좌수를 함께 저장합니다. 같은 종목·블록·버전의 자료가 일치하면 기존 증빙을 재사용합니다. 확정 이전의 장부 미반영분은 매도 계좌에 음수, 매수 계좌에 양수로 기록합니다. 계좌별 차이가 이 미반영분과 일치하면 복구 사례를 `RETRY_PENDING`으로, 설명할 수 없는 차이는 `OPEN`으로 기록합니다.

정상 체결의 결제 전에는 같은 확정 블록의 주소 유효기간, 공급량 및 계좌별 차이를 확인해 스냅샷을 저장합니다. 이 스냅샷은 공통 결제 반영의 기준으로 사용합니다. 결제 반영이 실패한 경우에만 DB 복구 사례를 기록합니다. 기존 발행·소각 이력이 가진 장부 버전이 종목의 버전보다 크면, 다음 권리 변경에서 이미 기록된 최대 버전 다음 값을 사용합니다.

전량 체결된 주문에 미결 체결 예약이 없으면 주문 예약의 남은 금액·좌수를 마지막 체결의 결제 트랜잭션에서 해제합니다.

| 필드 | PostgreSQL 타입 | NULL 허용 | 기본값 | 키 |
|---|---|---|---|---|
| `id` | uuid | 아니오 | `gen_random_uuid()` | UK, PK |
| `security_id` | uuid | 아니오 | — | UK, FK |
| `block_hash` | text | 아니오 | — |  |
| `block_number` | bigint | 아니오 | — |  |
| `ledger_version` | bigint | 아니오 | — | 기준 블록에 대응하는 업무 버전 명시 |
| `total_supply` | numeric(78,0) | 아니오 | — |  |
| `cumulative_burned` | numeric(78,0) | 아니오 | `0` |  |
| `created_at` | timestamptz | 기존 행만 허용 | `clock_timestamp()` | 신규 INSERT에서 NULL 차단 |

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

## `broker.chain_dispatch_envelopes`

| 컬럼 | 형식 | 용도 |
|---|---|---|
| attempt_id | UUID PK/FK | chain_attempts.id |
| signed_transaction | TEXT NOT NULL | 동일 거래 재제출용 서명 원문. API·로그 출력 금지, 확정 후 제거 |

## `broker.shedlock`

| 컬럼 | 형식 | 용도 |
|---|---|---|
| name | VARCHAR(64) PK | 스케줄 작업 이름 |
| lock_until | TIMESTAMP | 잠금 만료 시각 |
| locked_at | TIMESTAMP | 잠금 취득 시각 |
| locked_by | VARCHAR(255) | 실행 인스턴스 |

## 이슈 #160 공모 문서 추가 필드

`broker.offering_filings.submitted_at`은 신고 제출 시각, `document_ref`는 신고서 PDF 객체 키(TEXT, UNIQUE)다. `broker.offerings.disclosure_registered_at`은 설명서로 연결한 시각이다. 신규 신고에서는 두 참조가 같은 PDF를 가리킨다. 시각은 TIMESTAMPTZ, 기존 행 호환을 위해 새 컬럼은 NULL을 허용한다. [변경 DDL](../flyway/sql/V20261205141412__add_broker_offering_documents.sql)

## `broker.offering_filing_attachments`

| 필드 | 타입 | 제약 |
|---|---|---|
| `filing_id` | UUID | 복합 PK, offering_filings FK |
| `document_type` | TEXT | 복합 PK, FILING·DISCLOSURE·IP_VALUATION |
| `document_ref` | TEXT | NOT NULL, UNIQUE, 객체 키 |

기존 `offering_filings.document_ref`는 신고서 다운로드 호환용이다. 신규 공모의 `disclosure_ref`는 DISCLOSURE 첨부를 가리킨다. [변경 DDL](../flyway/sql/V20261205150913__add_broker_filing_attachments.sql)

## 이슈 #161 실적보고 심사 메타데이터

`broker.performance_reports`에 company_id(UUID), security_id(UUID, 종목 FK), decided_by(bigint, Broker 사용자 FK), decided_at(timestamptz)을 추가했다. `broker.report_document_refs.document_type`에는 Issuer 증빙 유형을 저장한다. 신규 컬럼은 기존 행과 호환되도록 NULL을 허용한다.

## 이슈 #162 분배 회차 시각

`broker.distribution_rounds.confirmed_at`, `completed_at`, `broker.payout_requests.requested_at`은 TIMESTAMPTZ이며, 기존 행 호환을 위해 NULL을 허용한다.
