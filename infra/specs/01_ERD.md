# ERD 및 서비스 소유권

서비스별 통합 메시지와 멱등성 기록은 각 소유 스키마에 배치한다. MTS 계정은 기존 bigint PK를 사용한다. 기존 계정의 이름·가입 시각은 NULL을 허용하고 신규 계정의 기본 역할·상태·가입 시각은 각각 INVESTOR, ACTIVE, now()다. 계정 상태에는 INACTIVE와 SUSPENDED도 허용한다.

## 서비스 간 논리 참조

| 원천 | 수신 측 기록 | 연결 기준 |
|---|---|---|
| MTS 회원 | Broker 투자자 | `investors.mts_user_id → mts.users.id` |
| Issuer 기업 | Broker 기업 판정·분배 지급 요청 | `company_decisions.company_id`와 `payout_requests.requested_by → issuer.companies.id` |
| Issuer 사업 | Broker 심사·실적 접수 | `external_project_id → issuer.projects.id` |
| Issuer 심사 요청 | Broker 심사 | Issuer가 만든 심사 ID를 `project_reviews.id`로 쓴다(`issuer.projects.current_review_id`) |
| Issuer 문서·계약 동의 | Broker 문서 참조·투자계약 | 원본 문서 ID·버전·체크섬, `accepted_by → issuer.users.id` |
| Issuer 발행 신청 | Broker 발행 신청 | Issuer가 만든 신청 ID를 `issuance_applications.id`로 쓴다(`issuer.projects.issuance_application_id`) |
| Issuer 실적 보고서 | Broker 실적 보고서 | Issuer가 만든 보고서 ID를 `performance_reports.id`로 쓴다(`issuer.performance_reports.id`) |
| Issuer 지급 요청 | Broker 지급 요청 | Issuer가 만든 ID를 `payout_requests.id`로 쓴다(`issuer.payout_requests.payout_request_id`), `issuer.payout_requests.round_id → broker.distribution_rounds.id` |
| Broker 공모·종목 | Issuer 사업 연결 | `issuer.projects.offering_id → broker.offerings.id`, `issuer.projects.security_id → broker.securities.id`(연결 통보로 저장) |

## 전송과 장부

Owner 1명당 Operator 1명이며 Broker 업무 서명에는 단일 Operator 계정을 사용한다. Owner 승인은 사람이 서명하고 매도 위임 승인에는 해당 투자자의 데모 계정을 사용한다.

팀원 2의 공통 전송 모듈은 업무 요청을 먼저 저장한다. 같은 서명 주소의 이전 제출 상태와 nonce 반영 여부를 확인하고 거래 초안을 만들 때 RPC의 `pending` nonce를 조회한다. 서명 완료 후 계산한 tx hash를 시도에 저장하고 커밋한 뒤 RPC에 전송한다. 다른 종목이나 업무도 같은 서명 주소를 사용하면 동일한 순서를 따른다.

팀원 3은 제출 결과가 불명확하면 기존 tx hash·nonce·업무 작업 키로 같은 시도를 조회한다. 영수증·예상 이벤트·확정 블록을 검증한 뒤 대사한다. 체인 성공 뒤 DB 반영이 실패하면 DB 반영만 재처리한다. 이 동작은 후속 백엔드 구현의 검수 기준이다.

작업 → 단계 → 시도 → 이벤트 순으로 기록한다. (체인, 거래 해시), (체인, 거래 해시, 로그 순번)별 중복을 차단한다. 같은 업무의 교체 시도에는 같은 nonce와 다른 tx hash를 기록할 수 있다. 발행과 소각은 종목당 각각 한 번이다. 현금·권리 원장은 추가 기록만 허용하고 확정 잔고에서 예약량을 초과할 수 없다. 기준일 스냅샷은 확정 블록과 장부 버전을 함께 고정한다.

## 물리 관계

| 이력 | 참조와 관계 |
|---|---|
| 기재별 정정 | 대사 사례의 승인 조치 → 원 권리 기재. 반영 조치 → 동일 사례의 승인 조치 및 새 권리 기재. 승인 한 건당 결과 한 건. |
| 단계 실패·복구 | chain_operation_steps 1:N chain_operation_step_events. 수동 인계 담당자는 broker.users를 참조한다. |
| 회차별 보류·재개 | distribution_rounds 1:N distribution_round_holds. 미해결 건은 최대 하나이며 처리 담당자는 broker.users를 참조한다. |

nonce 조회나 초안 생성 실패는 거래 시도 행 없이 `broker.chain_operation_steps.failure_code`에 기록한다. 초안 생성에 성공하면 실제 nonce로 시도 행을 만들고, 서명 후 해시와 서명 시각을 함께 기록한다.

증거금은 `broker.subscriptions → broker.margin_receipts → broker.margin_refunds` 순서로 연결한다. 한 수납 건에 여러 부분 환불이 가능하며 누적액은 원 수납액 이하다. 종목별 장부 버전은 `broker.securities.ledger_version`에서 발급하고, 권리 기재와 잔고에 같은 버전을 기록한다. 분배 기준 스냅샷·계좌별 명세·분배 회차는 한 트랜잭션에 저장한다.

아래 FK는 PostgreSQL 카탈로그에서 확인한 관계다. 복합 FK는 한 행에 표시한다.

### create_issuer_users

| 자식 테이블 | FK → 부모 |
|---|---|
| `issuer.users` | 독립 테이블 또는 외부 논리 참조 |

### create_broker_users

| 자식 테이블 | FK → 부모 |
|---|---|
| `broker.users` | 독립 테이블 또는 외부 논리 참조 |

### create_mts_users_investors

| 자식 테이블 | FK → 부모 |
|---|---|
| `mts.users` | 독립 테이블 |
| `mts.investors` | `(user_id) → mts.users(id)` |

### extend_service_accounts

| 자식 테이블 | FK → 부모 |
|---|---|
| `broker.sessions` | `(user_id) → broker.users(id)` |
| `issuer.sessions` | `(user_id) → issuer.users(id)` |
| `mts.sessions` | `(user_id) → mts.users(id)` |

Broker의 Refresh Token 기록은 위 `broker.sessions`와 직원 관계를 재사용한다.
Issuer의 Refresh Token 기록은 위 `issuer.sessions`와 사용자 관계를 재사용한다. 갱신할 때마다 같은 사용자의 새 행이 생기고 쓴 행은 `ROTATED`로 남는다([allow_rotated_issuer_sessions](../flyway/sql/V20261206153541__allow_rotated_issuer_sessions.sql), FK 변경 없음).

### create_service_integration_tables

| 자식 테이블 | FK → 부모 |
|---|---|
| `broker.idempotency_records` | 독립 테이블 또는 외부 논리 참조 |
| `broker.integration_inboxes` | 독립 테이블 또는 외부 논리 참조 |
| `broker.integration_outboxes` | 독립 테이블 또는 외부 논리 참조 |
| `broker.company_registration_decisions` | 결정 직원 `decided_by` → `broker.users.id`; 기업 ID는 Issuer에 대한 논리 참조 |
| `broker.company_registration_requests` | `company_id`는 Issuer 기업 ID의 논리 참조. Broker가 받은 최신 등록 요청 시각을 보관 |
| `issuer.idempotency_records` | 독립 테이블 또는 외부 논리 참조 |
| `issuer.integration_inboxes` | 독립 테이블 또는 외부 논리 참조 |
| `issuer.integration_outboxes` | 독립 테이블 또는 외부 논리 참조 |
| `mts.idempotency_records` | 독립 테이블 또는 외부 논리 참조 |
| `mts.integration_outboxes` | 독립 테이블 또는 외부 논리 참조 |

### create_issuer_companies_and_projects

| 자식 테이블 | FK → 부모 |
|---|---|
| `issuer.companies` | 독립 테이블 또는 외부 논리 참조 |
| `issuer.company_documents` | `(company_id) → issuer.companies(id)`<br>`(uploaded_by) → issuer.users(id)` |
| `issuer.company_members` | `(company_id) → issuer.companies(id)`<br>`(user_id) → issuer.users(id)` |
| `issuer.payout_requests` | `(project_id) → issuer.projects(id)` |
| `issuer.performance_reports` | `(project_id) → issuer.projects(id)` |
| `issuer.project_documents` | `(project_id) → issuer.projects(id)`<br>`(uploaded_by) → issuer.users(id)` |
| `issuer.projects` | `(company_id) → issuer.companies(id)` |
| `issuer.report_documents` | `(document_id) → issuer.project_documents(id)`<br>`(report_id) → issuer.performance_reports(id)` |

### create_broker_reviews_and_offerings

| 자식 테이블 | FK → 부모 |
|---|---|
| `broker.company_decisions` | `(staff_id) → broker.users(id)` |
| `broker.investment_contracts` | `(application_id) → broker.issuance_applications(id)` |
| `broker.issuance_applications` | `(review_id) → broker.project_reviews(id)`<br>`(decided_by) → broker.users(id)` |
| `broker.offering_filings` | `(offering_id) → broker.offerings(id)` |
| `broker.offerings` | `(application_id) → broker.issuance_applications(id)` |
| `broker.project_reviews` | `id`는 Issuer 심사 ID, `external_project_id`와 `company_id`는 Issuer 사업·기업 ID에 대한 논리 참조 |
| `broker.review_actions` | `(review_id) → broker.project_reviews(id)`<br>`(staff_id) → broker.users(id)`. 보완 요청의 증빙 종류를 기록하며 심사 행의 상태 변경 순번과 함께 사용한다. |
| `broker.review_document_refs` | `(review_id) → broker.project_reviews(id)` |
| `broker.securities` | `(offering_id) → broker.offerings(id)` |
| `broker.valuations` | `(review_id) → broker.project_reviews(id)` |

### create_broker_investors_and_accounts

투자자와 모의 증권계좌는 `1 → 0..1` 관계다. 폐쇄 계좌도 포함하며 [투자자 ID 유일성 제약](../flyway/sql/V20261204080840__enforce_single_securities_account_per_investor.sql)을 적용한다.

| 자식 테이블 | FK → 부모 |
|---|---|
| `broker.institutions` | 독립 테이블 또는 외부 논리 참조 |
| `broker.investor_verifications` | `(investor_id) → broker.investors(id)`<br>`(verified_by) → broker.users(id)` |
| `broker.investors` | 독립 테이블 또는 외부 논리 참조 |
| `broker.securities_accounts` | `(institution_id) → broker.institutions(id)`<br>`(investor_id) → broker.investors(id)` |
| `broker.account_pins` | `(account_id) → broker.securities_accounts(id)` |
| `broker.wallet_bindings` | `(account_id) → broker.securities_accounts(id)` |

### create_broker_chain_operations

[단계 제약 변경](../flyway/sql/V20261204014017__add_chain_control_phases.sql)은 `chain_operations.phase`와 `chain_operation_steps.step_type`에 `RESTRICT`, `SUSPEND_TRADING`, `RESUME_TRADING`을 추가한다.

| 자식 테이블 | FK → 부모 |
|---|---|
| `broker.chain_attempts` | `(operation_id, chain_id) → broker.chain_operations(id, chain_id)`<br>`(step_id, operation_id) → broker.chain_operation_steps(id, operation_id)` |
| `broker.chain_events` | `(attempt_id, chain_id, tx_hash) → broker.chain_attempts(id, chain_id, tx_hash)` |
| `broker.chain_operation_steps` | `(operation_id) → broker.chain_operations(id)` |
| `broker.chain_operations` | `(security_id) → broker.securities(id)` |
| `broker.chain_poll_cursors` | 독립 테이블. 복합 PK의 `chain_id`는 양수만 허용한다. |

### create_broker_contracts_and_identity

| 자식 테이블 | FK → 부모 |
|---|---|
| `broker.claim_registrations` | `(identity_registration_id) → broker.identity_registrations(id)` |
| `broker.contract_registrations` | `(security_id) → broker.securities(id)` |
| `broker.contract_role_bindings` | `(contract_id) → broker.contract_registrations(id)` |
| `broker.identity_registrations` | `(security_id) → broker.securities(id)`<br>`(verification_record_id) → broker.investor_verifications(id)`<br>`(wallet_binding_id) → broker.wallet_bindings(id)` |
| `broker.token_restriction_actions` | `(account_id) → broker.securities_accounts(id)`<br>`(operation_id) → broker.chain_operations(id)`<br>`(requested_by) → broker.users(id)`<br>`(security_id) → broker.securities(id)` |
| `broker.trading_control_actions` | `(operation_id) → broker.chain_operations(id)`<br>`(requested_by) → broker.users(id)`<br>`(security_id) → broker.securities(id)` |

### create_broker_chain_registration_requests

| 자식 테이블 | FK → 부모 |
|---|---|
| `broker.chain_registration_requests` | `(operation_id) → broker.chain_operations(id)`<br>`(registration_id) → broker.contract_registrations(id)` |

등록 요청은 작업당 한 건이다. `registration_id`는 같은 종목과 체인의 대표 Token 등록 행을 가리킨다. 접수 시 요청과 작업을 같은 트랜잭션에서 저장한다. 요청 원본으로 재검증하며 확정 블록·코드·역할의 검증 결과는 기존 등록 및 역할 테이블에 기록한다.

### create_broker_subscriptions_and_issuance

| 자식 테이블 | FK → 부모 |
|---|---|
| `broker.allocation_lines` | `(allocation_run_id) → broker.allocation_runs(id)`<br>`(subscription_id) → broker.subscriptions(id)` |
| `broker.allocation_runs` | `(offering_id) → broker.offerings(id)` |
| `broker.disclosure_acks` | `(account_id) → broker.securities_accounts(id)`<br>`(offering_id) → broker.offerings(id)` |
| `broker.electronic_registrations` | `(allocation_run_id) → broker.allocation_runs(id)`<br>`(payment_reconciliation_id, allocation_run_id) → broker.payment_reconciliation_runs(id, allocation_run_id)` |
| `broker.funding_payouts` | `(issuance_id) → broker.initial_issuances(id)` |
| `broker.initial_issuances` | `(allocation_run_id) → broker.allocation_runs(id)`<br>`(registration_id, allocation_run_id) → broker.electronic_registrations(id, allocation_run_id)`<br>`(security_id) → broker.securities(id)` |
| `broker.issuance_manifest_lines` | `(account_id) → broker.securities_accounts(id)`<br>`(issuance_id) → broker.initial_issuances(id)` |
| `broker.owner_approvals` | `(operation_id) → broker.chain_operations(id)` |
| `broker.payment_reconciliation_runs` | `(allocation_run_id) → broker.allocation_runs(id)` |
| `broker.subscription_payments` | `(allocation_line_id, allocation_run_id) → broker.allocation_lines(id, allocation_run_id)`<br>`(allocation_run_id) → broker.allocation_runs(id)` |
| `broker.subscriptions` | `(account_id) → broker.securities_accounts(id)`<br>`(acknowledgment_id, account_id, offering_id) → broker.disclosure_acks(id, account_id, offering_id)`<br>`(offering_id) → broker.offerings(id)` |

### create_broker_orders_and_executions

| 자식 테이블 | FK → 부모 |
|---|---|
| `broker.exchange_order_attempts` | `(order_id) → broker.trade_orders(id)` |
| `broker.execution_reservations` | `(execution_id) → broker.executions(id)`<br>`(reservation_id) → broker.order_reservations(id)` |
| `broker.executions` | `(buy_order_id, security_id) → broker.trade_orders(id, security_id)`<br>`(security_id) → broker.securities(id)`<br>`(sell_order_id, security_id) → broker.trade_orders(id, security_id)` |
| `broker.order_cancellations` | `(order_id) → broker.trade_orders(id)` |
| `broker.order_reservations` | `(order_id) → broker.trade_orders(id)` |
| `broker.trade_orders` | `(account_id) → broker.securities_accounts(id)`<br>`(security_id) → broker.securities(id)` |

### create_broker_settlements_and_ledgers

| 자식 테이블 | FK → 부모 |
|---|---|
| `broker.cash_balances` | `(account_id) → broker.securities_accounts(id)` |
| `broker.cash_ledger_entries` | `(account_id) → broker.securities_accounts(id)`<br>`(cash_settlement_id) → broker.cash_settlements(id)` |
| `broker.cash_settlements` | `(execution_id) → broker.executions(id)` |
| `broker.positions` | `(account_id) → broker.securities_accounts(id)`<br>`(security_id) → broker.securities(id)` |
| `broker.rights_ledger_entries` | `(account_id) → broker.securities_accounts(id)`<br>`(operation_id) → broker.chain_operations(id)`<br>`(security_id) → broker.securities(id)` |

### create_broker_snapshots_and_reconciliation

| 자식 테이블 | FK → 부모 |
|---|---|
| `broker.ledger_snapshots` | `(security_id) → broker.securities(id)`. 신규 행의 `created_at`은 스냅샷 저장 시각이다. 마이그레이션 이전 행의 생성 시각은 NULL로 보존한다. |
| `broker.reconciliation_actions` | `(actor_id) → broker.users(id)`<br>`(case_id) → broker.reconciliation_cases(id)` |
| `broker.reconciliation_cases` | `(operation_id) → broker.chain_operations(id)`<br>`(snapshot_id) → broker.ledger_snapshots(id)` |
| `broker.snapshot_balances` | `(account_id) → broker.securities_accounts(id)`<br>`(snapshot_id) → broker.ledger_snapshots(id)` |

### create_broker_distributions_and_closeouts

| 자식 테이블 | FK → 부모 |
|---|---|
| `broker.closeouts` | `(security_id) → broker.securities(id)`<br>`(snapshot_id, security_id) → broker.ledger_snapshots(id, security_id)` |
| `broker.distribution_lines` | `(account_id) → broker.securities_accounts(id)`<br>`(round_id) → broker.distribution_rounds(id)` |
| `broker.distribution_payments` | `(line_id) → broker.distribution_lines(id)` |
| `broker.distribution_rounds` | `(report_id) → broker.performance_reports(id)`<br>`(security_id) → broker.securities(id)`<br>`(snapshot_id, security_id) → broker.ledger_snapshots(id, security_id)` |
| `broker.payout_requests` | `(round_id) → broker.distribution_rounds(id)` |
| `broker.performance_reports` | 독립 테이블 또는 외부 논리 참조 |
| `broker.redemption_manifest_lines` | `(account_id) → broker.securities_accounts(id)`<br>`(closeout_id) → broker.closeouts(id)` |
| `broker.report_document_refs` | `(report_id) → broker.performance_reports(id)` |

## Broker 전송 Worker (#104)

`chain_attempts` 1건에 미확정 서명 원문(`chain_dispatch_envelopes`)을 최대 1건 연결한다. 시도와 원문을 함께 커밋한 뒤 제출하며 정규 블록 확정 시 원문을 제거한다. `shedlock`은 Worker 실행 잠금을 보관한다.

## Issuer 심사 결과·생성 시각 (#131, ADR-92)

`issuer.companies`에 심사 결과 사유 `review_reason`(NULL 허용)과 상태 변경 시각 `status_changed_at`, `issuer.projects`에 등록 시각 `created_at`을 추가했다. 컬럼 추가만 했으며 FK·제약 변경은 없다. 기존 행의 두 시각은 마이그레이션 실행 시각으로 채웠다. [변경 DDL](../flyway/sql/V20261203103310__add_issuer_review_and_created_at_columns.sql)

## Issuer 우편함 재시도·심사 ID (#147, ADR-93)

`issuer.integration_outboxes`에 재시도 컬럼 `attempt_count`·`next_attempt_at`·`last_error_code`와 저장 순서 번호 `delivery_order`(BIGINT 자동 증가)를 추가하고 `status`에 FAILED를 허용했다. `issuer.projects`에 지금 심사의 ID `current_review_id`(NULL 허용, Broker `project_reviews.id`와 같은 값을 쓰는 논리 참조)와 마지막으로 반영한 심사 결과 순번 `current_review_sequence`(BIGINT, 기본 0, 0 이상 CHECK)를 추가했다. 전달기 실행 잠금 `issuer.shedlock`을 새로 만들었다(독립 테이블). FK 추가는 없다. [변경 DDL](../flyway/sql/V20261204011850__add_issuer_outbox_retry_shedlock_and_current_review.sql)

## Issuer 발행 신청·연결·지급 요청 (#171, ADR-93)

`issuer.projects`에 발행 신청 ID `issuance_application_id`(NULL 허용, UNIQUE)와 Broker 연결 통보로 받는 `offering_id`·`security_id`(NULL 허용)를 추가했다. 세 값 모두 Broker 행을 가리키는 논리 참조라 FK가 없다. 분배 지급 요청 기록 `issuer.payout_requests`(PK `payout_request_id`, `(project_id) → issuer.projects(id)`, UNIQUE `(round_id, expected_version)`)를 새로 만들었다. [변경 DDL](../flyway/sql/V20261205140321__add_issuer_project_issuance_links.sql)

## Broker 발행 신청 생성 시각 (#180)

`broker.issuance_applications`에 생성 시각 `created_at`(TIMESTAMPTZ NOT NULL, 기본 now())을 추가했다. 사업의 현재 계약은 가장 최근 발행 신청(created_at 내림차순, 같으면 id)에서 고른다. 기존 행은 마이그레이션 실행 시각으로 모두 같아 id 순이다. 컬럼 추가만 했으며 FK·제약 변경은 없다. [변경 DDL](../flyway/sql/V20261205075445__add_broker_issuance_application_created_at.sql)

`broker.issuance_applications`에 발행인이 신청한 공모 희망 시작·종료 시각, 희망 최소 성립 비율, 신청 사유를 추가했다. 기존 이벤트로 생성된 신청에서는 모두 NULL이다. [희망 조건 DDL](../flyway/sql/V20261206122026__add_broker_issuance_application_preferences.sql)

계약 PDF는 `broker.investment_contract_documents`에 신청 ID와 저장소 참조를 둔다. 계약 버전은 `(application_id, contract_document_id)`로 같은 신청의 PDF를 가리킨다. 기존 버전의 파일 연결은 NULL을 허용한다. [계약 PDF DDL](../flyway/sql/V20261206145651__add_broker_investment_contract_documents.sql)

계약 거절 시 `broker.investment_contracts`에 거절한 Issuer 사용자 ID, 시각, 선택 사유를 기록한다. 계약 상태 CHECK에 REJECTED, 발행 신청 상태 CHECK에 CANCELLED를 추가했다. [변경 DDL](../flyway/sql/V20261205140322__add_broker_contract_outcomes.sql)

## 공모 PDF 연결

`broker.offering_filings.document_ref`는 신고서 PDF의 객체 키다. `broker.offerings.disclosure_ref`는 최신 투자설명서 PDF를 가리킨다. 신규 신고는 동일 PDF 객체를 두 필드에서 참조한다. PDF는 Broker 전용 객체 저장소에 보관한다. [변경 DDL](../flyway/sql/V20261205141412__add_broker_offering_documents.sql)

## 증권신고 서류별 첨부

`broker.offering_filing_attachments.filing_id`는 `broker.offering_filings.id`를 참조한다. 신고 건과 문서 유형에 한 파일만 연결한다. [변경 DDL](../flyway/sql/V20261205150913__add_broker_filing_attachments.sql)

## 실적보고 심사

`broker.performance_reports.security_id`는 발행 종목, `decided_by`는 심사한 Broker 직원을 참조한다. 기업 ID는 Issuer 논리 참조다. 기존 보고서에는 새 참조가 없을 수 있다.

## 분배 회차 지급 이력

회차 확정·완료 시각은 `broker.distribution_rounds`, 요청 접수 시각은 `broker.payout_requests`에 기록한다. 기존 FK와 지급 행별 PAID 유일 인덱스를 재사용한다.

## Issuer 기업 담당자 정보·승인 요청 시각 (#232)

`issuer.companies`에 대표자 이름 `representative_name`, 담당자 이름 `manager_name`, 담당자 연락처 `manager_phone`, 마지막 승인 요청 시각 `registration_requested_at`을 추가했다. 모두 NULL 허용이며 컬럼 추가만 했고 FK·제약 변경은 없다. 기존 PENDING 기업의 요청 시각은 `status_changed_at`으로 채우고 나머지 기존 행은 NULL이다. 개인정보라 블록체인과 이벤트에는 쓰지 않는다. [변경 DDL](../flyway/sql/V20261207072528__add_company_contact_and_registration_requested_at.sql)
