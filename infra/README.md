# 로컬 DB 구축 및 사용 가이드

PostgreSQL 18.7과 Flyway 12.4.0을 사용한다. 이슈 #92 적용 후 업무 테이블은 Issuer 12개, Broker 65개, MTS 5개이며 Flyway 이력은 별도 1개다.

Broker 웹은 공용 Nginx를 통해 Spring Boot API에 연결한다. [Broker 실행 안내](../frontend/broker/README.md#통합-배포) · [인증 API 명세](specs/02_API_SPEC.md#broker-토큰-갱신-전환-174)

배포 환경의 헬스 체크 주소, 종료 대기 시간, 로그 필드 규칙은 [배포·운영 안내](OPERATIONS.md)에 있다.

## 최초 구축 및 기존 DB 업그레이드

지원하는 출발점은 빈 DB와 #91까지 적용한 dev DB다. 이전 #93 초안(UUID 회원 키)을 적용한 로컬 볼륨은 보관하고, 수정본은 아래 별도 프로젝트명·포트로 새 볼륨에 구축한다.

팀 저장소에 변경 사항이 병합된 뒤 일반 터미널에서 작업 트리를 확인하고 `git switch dev`, `git pull --ff-only origin dev`로 최신 코드를 받는다. 아래 명령은 저장소 루트에서 실행한다. Windows PowerShell에서 스크립트 실행 정책에 걸리면 `pnpm.cmd`를 사용한다.

1. Node.js 26.13.1, pnpm 12.21.0, Java 21, Gitleaks 8.30.1과 Docker Compose v2 이상을 준비한다. Docker Desktop을 시작하고 `pnpm check-env`, `pnpm install --frozen-lockfile`을 실행한다.
2. 처음 설정하는 로컬에서는 루트에서 `.env.example`을 `.env`로 복사하고(PowerShell 최초 설정 예시 `if (!(Test-Path .env)) { Copy-Item .env.example .env }`) `DB_PASSWORD`, `ISSUER_DB_PASSWORD`, `BROKER_DB_PASSWORD`, `MTS_DB_PASSWORD`, `MIGRATION_DB_PASSWORD`에 각각 로컬 비밀번호를 입력한다. DB만 구축할 때는 JWT·Sepolia 설정을 비워 둘 수 있다. 기존 볼륨에는 초기 생성 시점의 DB 이름·계정·비밀번호를 사용한다. 설정을 공유할 때는 변수 이름만 전달한다.
3. 기존 DB가 있는 PC에서 처음부터 재현하려면 별도 작업 폴더의 새 `.env`에 아래 값을 설정한다. 기존 `DB_NAME`, `DB_PORT` 줄은 교체한다. 이 PC에서 사용한 적 없는 Compose 프로젝트명과 빈 포트를 선택한다. 예시에서 생성되는 볼륨은 `won93-bigint-check_postgres-data`다. 신규 설치만 필요한 팀원은 기본값을 사용해도 된다.

   ```dotenv
   COMPOSE_PROJECT_NAME=won93-bigint-check
   DB_NAME=won93_guide
   DB_PORT=55493
   ```

4. 저장소 루트에서 아래 명령을 실행한다. 빈 DB의 첫 `db:info`에는 SQL 15개가 Pending, 마지막에는 15개가 Success로 표시된다.

```sh
pnpm infra:up
pnpm db:info
pnpm db:migrate
pnpm db:validate
pnpm db:info
```

처음에는 기존 인증 SQL부터 순서대로 실행한다. 기존 환경은 미적용 버전부터 시작한다. 최종 버전은 `20261201133256`이며 이슈 #92 기준 이력은 15개다. `pnpm db:migrate` 재실행 결과가 `No migration necessary`인지 확인한다. 종료는 `pnpm infra:down`을 사용한다.

## 프런트엔드 통합 배포

개발 중에는 `pnpm fe:dev`로 Issuer(`http://localhost:3001/issuer/`), Broker(`http://localhost:3002/`), MTS(`http://localhost:3003/mts/`)를 실행한다. `pnpm fe:build`는 각 앱의 `dist`를 생성한다.

Issuer와 MTS는 React Router의 기본 경로를 각 앱의 Vite `base`와 일치시킨다. 현재 두 앱에 등록된 화면은 홈이며, 로그인 화면과 보호 경로는 각 앱의 인증 기능을 구현할 때 추가한다.

각 앱의 Dockerfile이 자체 `dist`를 빌드한다. Docker Buildx Bake가 세 빌드 결과물을 공용 Nginx 이미지에 모은다. `pnpm deploy:web:build`는 이 이미지와 의존하는 프런트 빌드만 실행한다. 전체 구성은 `pnpm deploy:build`로 빌드하고 `pnpm deploy:up`으로 실행한다. 기본 로컬 진입점은 `http://localhost:8080`이다.

| 화면 | 브라우저의 API 요청 경로 | Nginx 전달 대상 |
| --- | --- | --- |
| `/issuer/` | `/issuer/api/*` | Issuer `:8081/api/*` |
| `/broker/` | `/broker/api/*` | Broker `:8082/api/*` |
| `/mts/` | `/mts/api/*` | MTS `:8083/api/*` |

세 앱의 OpenAPI 경로에는 이미 `/api/v1`이 포함돼 있으므로 브라우저 API 기본 주소는 `/issuer`, `/broker`, `/mts`를 사용한다. Nginx는 앱 접두어를 제거해 각 Spring Boot 서버로 전달한다. Issuer·MTS의 로컬 Vite도 같은 규칙을 쓴다.

Nginx의 호스트 바인딩 주소와 포트는 `WEB_BIND_ADDRESS`, `WEB_PORT`로 설정한다. Broker 갱신 쿠키는 브라우저 주소에 맞는 경로로 전달된다. 외부 배포에서는 HTTPS를 적용한다.

통합 배포 확인 시 세 앱의 홈을 열고 `/broker/login`을 주소창에 직접 입력한 뒤 새로고침한다. Nginx는 화면 요청에 각 앱의 `index.html`을 제공하고, 누락된 정적 파일에는 HTTP 404를 반환한다. Issuer·MTS의 미등록 화면 경로에는 React Router가 안내를 표시한다.

## 적용 순서

기존 `V20261130070311`이 `issuer.users`를 만들고 `V20261201035127`이 `broker.users`를 만든다. dev의 V20261201081756이 만든 mts.users와 mts.investors 및 bigint 회원 키도 재사용한다. Broker의 `created_at`은 업그레이드 전 직원에게 NULL, 이후 신규 직원에게 현재 시각을 기본값으로 적용한다.

| 순서 | Flyway 버전 | 소유 데이터 |
|---|---|---|
| 1 | [20261201133239](flyway/sql/V20261201133239__extend_service_accounts.sql) | 서비스 계정·세션 |
| 2 | [20261201133242](flyway/sql/V20261201133242__create_service_integration_tables.sql) | 서비스별 멱등 요청·메시지 |
| 3 | [20261201133243](flyway/sql/V20261201133243__create_issuer_companies_and_projects.sql) | Issuer 기업·사업·원본 서류·실적 |
| 4 | [20261201133245](flyway/sql/V20261201133245__create_broker_reviews_and_offerings.sql) | Broker 심사·공모·종목 |
| 5 | [20261201133247](flyway/sql/V20261201133247__create_broker_investors_and_accounts.sql) | 투자자·증권계좌·검증·주소 |
| 6 | [20261201133248](flyway/sql/V20261201133248__create_broker_chain_operations.sql) | 체인 작업·단계·시도·이벤트·커서 |
| 7 | [20261201133249](flyway/sql/V20261201133249__create_broker_contracts_and_identity.sql) | 컨트랙트·권한·Identity·Claim·거래 제한 |
| 8 | [20261201133250](flyway/sql/V20261201133250__create_broker_subscriptions_and_issuance.sql) | 청약·배정·납입·대사·전자등록·최초 발행·Owner 승인 |
| 9 | [20261201133252](flyway/sql/V20261201133252__create_broker_orders_and_executions.sql) | 주문·체결·자산 예약·취소 |
| 10 | [20261201133253](flyway/sql/V20261201133253__create_broker_settlements_and_ledgers.sql) | 현금 결제·잔고·현금 및 권리 원장 |
| 11 | [20261201133255](flyway/sql/V20261201133255__create_broker_snapshots_and_reconciliation.sql) | 기준일 스냅샷·대사·재처리 이력 |
| 12 | [20261201133256](flyway/sql/V20261201133256__create_broker_distributions_and_closeouts.sql) | 분배 회차·지급·종료·소각 명세 |

## 접속 및 권한

호스트는 기본 `127.0.0.1`, 포트는 `DB_PORT`(기본 5432), DB는 `DB_NAME`(기본 woncoin)이다. DBeaver 또는 psql에서 사용자별 `*_DB_USER`와 `*_DB_PASSWORD`를 사용한다. 예를 들어 루트 터미널에서 `psql -h 127.0.0.1 -p 5432 -U broker_user -d woncoin -W`로 접속한다. 커스텀 역할명·포트는 자신의 설정에 맞춘다. 세 서비스의 JDBC `currentSchema`는 각각 `issuer`, `broker`, `mts`다.

| 계정 | USAGE 스키마 | 업무 테이블 쓰기 |
|---|---|---|
| Issuer | issuer, corp, investment, common | issuer 소유 기업·서류·사업·사용자·세션·연동 |
| Broker | broker, corp, investment, ledger, common | broker 소유 업무·장부·블록체인 연동 |
| MTS | mts, investment, common | mts 사용자·투자자 프로필·세션·멱등 요청·발송 이벤트 |
| Flyway | issuer, broker, mts, corp, investment, ledger, common, flyway_history | 관리 스키마 소유자. 로컬 진단과 마이그레이션에 사용 |

공유 스키마의 USAGE는 개별 객체 권한과 별도다. #92의 업무 테이블은 서비스 전용 스키마에 배치한다. 소유 서비스에 SELECT·INSERT와 명세상 변경이 필요한 테이블의 UPDATE만 부여한다. 확정 원장, 고정 스냅샷, 명세 행, 취소·대사 조치 이력은 추가 기재 방식이다. 새 UUID PK는 시퀀스를 사용하지 않는다. 기존 IDENTITY PK는 앱의 정상 INSERT로 발급된다. 각 파일의 마지막 GRANT가 테이블별 권한의 기준이다.

SQL 클라이언트에서 다음 쿼리로 테이블·ID 생성 방식·접근 범위를 확인할 수 있다. 전체 이력과 스키마의 조회에는 마이그레이션 계정을 사용한다.

```text
SELECT installed_rank, version, description, success
FROM flyway_history.flyway_schema_history ORDER BY installed_rank;

SELECT schemaname, count(*) FROM pg_tables
WHERE schemaname IN ('issuer', 'broker', 'mts', 'flyway_history')
GROUP BY schemaname ORDER BY schemaname;

SELECT table_schema, table_name FROM information_schema.tables
WHERE table_schema IN ('issuer', 'broker', 'mts') ORDER BY 1, 2;

SELECT table_schema, column_name, data_type, is_identity
FROM information_schema.columns WHERE table_name = 'users' AND column_name = 'id';

SELECT current_user, has_schema_privilege('broker', 'USAGE') AS broker_usage,
       has_schema_privilege('broker', 'CREATE') AS broker_create;
```

## 팀별 데이터 책임

아래 이름은 `broker` 스키마의 실제 테이블이다. 담당은 코드에서 쓰기를 맡는 모듈을 뜻하며, 세 팀의 Broker 모듈은 같은 Broker 서비스 계정을 사용한다.

| 담당·업무 | 읽는 테이블 | 쓰는 테이블과 책임 |
|---|---|---|
| 팀원 1 · 종목·신원 등록 | `securities`, `investors`, `securities_accounts`, `wallet_bindings`, `investor_verifications` | 컨트랙트·역할은 `contract_registrations`, `contract_role_bindings`, 신원·자격 증빙은 `identity_registrations`, `claim_registrations`에 기록한다. |
| 팀원 1 · 거래 제한 | 종목·계좌·컨트랙트와 자격 증빙 | `token_restriction_actions`, `trading_control_actions`에 조치를 기록한다. 종목 상태 변경은 Broker 도메인 서비스, 체인 송신은 공통 전송 모듈을 호출한다. |
| 팀원 2 · 최초 발행 | `offerings`, `disclosure_acks`, `subscriptions`, `allocation_runs`, `allocation_lines`, `subscription_payments`, `payment_reconciliation_runs`, `electronic_registrations`, `wallet_bindings` | `initial_issuances`에 진행 상태, `issuance_manifest_lines`에 고정 명세, `owner_approvals`에 승인 증빙을 기록한다. 청약·납입 자료는 Broker가 관리한다. |
| 팀원 2 · 종료와 소각 | `executions`, `positions`, `distribution_rounds`, `distribution_payments`, `ledger_snapshots`, `snapshot_balances` | `closeouts`, `redemption_manifest_lines`, `owner_approvals`에 기록한다. 발행·소각 명세 행은 추가만 한다. 보유량·원장 변경은 Broker 도메인 서비스에 요청한다. |
| 팀원 2 · 공통 전송 | 기존 업무 키·단계·서명 시도 | `chain_operations`, `chain_operation_steps`, `chain_attempts`를 관리한다. 팀원 1·3은 같은 모듈을 사용한다. |
| 팀원 3 · 주문·체결 | `securities`, `securities_accounts`, `wallet_bindings`, `investor_verifications`, `cash_balances`, `positions` | Broker 주문·체결 서비스가 `trade_orders`, `executions`, `order_reservations`, `execution_reservations`, `exchange_order_attempts`를 기록·갱신하고 `order_cancellations`에 취소 이력을 추가한다. |
| 팀원 3 · 결제와 권리 이전 | 체결, 양 계좌 잔고, 예약, 확정 이벤트 | Broker 결제 서비스가 `cash_settlements`, `cash_balances`, `positions` 및 예약을 갱신하고 `cash_ledger_entries`, `rights_ledger_entries`에 추가한다. 한 체결의 현금·권리·예약을 같은 트랜잭션으로 반영한다. |
| 팀원 3 · 이벤트·대사 | `chain_operations`, `chain_operation_steps`, `chain_attempts`, 잔고와 원장 | `chain_events`, `chain_poll_cursors`로 수신·확정 위치를 추적한다. `ledger_snapshots`, `snapshot_balances`를 추가하고 `reconciliation_cases` 상태를 갱신하며 `reconciliation_actions`에 조치 이력을 추가한다. |

MTS 화면은 MTS API를 사용하고, 증권 업무는 Broker가 자기 DB 계정으로 처리한다. 발행인 지급 요청의 `broker.payout_requests.requested_by`는 발행 기업의 UUID다. Issuer가 로그인 사용자의 소속을 검증하며 다른 서비스 스키마에 FK를 만들지 않는다.

## DB 제약과 백엔드 검증

- DB는 필수 FK, 거래 해시·이벤트·작업 키·체결 ID·발행·소각의 유일성, 자산 범위와 확정 잔고 대비 예약량을 검사한다. 동일 멱등 키의 본문 비교와 이전 응답 반환은 각 서비스가 처리한다.
- 원화는 NUMERIC(19,0), 좌수·nonce·gas는 NUMERIC(78,0)으로 저장한다. 부호 있는 원장 증감은 별도로 허용한다. PostgreSQL은 scale이 0인 컬럼에 소수 입력 시 반올림하므로, 업무 API는 먼저 정수 문자열을 검증하고 분배금 내림은 계산 경계 한 곳에서 수행한다.
- Broker는 양쪽 주문을 같은 순서로 잠근 후 주문 방향, 계좌·종목, 체결 잔량, 수수료를 포함한 재원과 예약 합계를 확인한다. 전체 청약 한도, 명세 합계, 단계 전이, 이벤트와 기준 블록 대사도 서비스 책임이다.
- 팀원 2는 (체인, 서명 주소)별로 이전 거래의 제출과 nonce 반영을 확인한 뒤 초안을 만든다. 서명된 해시를 먼저 커밋한다. 팀원 3은 결과 불명 시 기존 해시·nonce·작업 키를 조회하고, 체인 성공 뒤 DB만 실패했다면 장부 반영만 재시도한다. 단일 Operator 설정, Owner 수동 서명, 투자자 데모 계정의 위임 승인은 후속 모듈에서 검증한다.

## Broker 공모 문서 저장소

로컬에서 공모 PDF를 테스트할 때는 `.env`에 Broker 전용 `BROKER_STORAGE_BUCKET`, `BROKER_STORAGE_ACCESS_KEY`, `BROKER_STORAGE_SECRET_KEY`를 설정하고 `pnpm storage:up`을 실행한다. MinIO 초기화는 해당 버킷의 조회·쓰기·삭제 권한만 Broker 계정에 준다. 두 서비스의 버킷과 접근 키 값은 각각 달라야 한다.

배포에서는 Broker 전용 S3 버킷과 해당 버킷으로 권한이 제한된 배포 자격 증명을 준비한다. 저장소에는 신고서와 투자설명서 PDF를 보관하고, DB에는 객체 참조와 처리 시각을 저장한다.

## 로컬 테스트 데이터

`pnpm db:seed:local`은 기존 개발용 Broker 직원만 준비한다. 아래 선택 시드는 별도 파일이며 일반 마이그레이션에서 실행되지 않는다. 고정된 합성 ID로 같은 시드를 다시 실행해도 중복되지 않는다. 샘플 종목은 PREPARING, 계좌는 PENDING이다. 온체인 검증 결과와 실제 체결·확정 잔고는 후속 업무 흐름으로 생성한다.

마이그레이션을 마치면 저장소 루트에서 실행한다. 두 명령은 Docker 이미지에 들어 있는 PostgreSQL 클라이언트를 사용한다.

```sh
pnpm db:seed:local
pnpm db:demo:local
```

첫 명령은 `staff01`을 준비하며 같은 로그인 ID가 있으면 개발용 비밀번호와 상태를 재설정한다. 둘째 명령은 각 서비스 계정으로 접속해 데모 행을 추가하고 아래 네 조회 결과를 출력한다. 빈 DB에 처음 적용했을 때 각 조회 결과는 한 행이다.

| 조회 | 기대 결과 |
|---|---|
| Broker 공모·종목 | `LOCAL-DEMO-92`, 종목 `PREPARING`, 공모 `DRAFT`, 목표 10,000좌, 단가 10,000원 |
| Broker 증권계좌 | 기관 `LOCAL-DEMO-92`, 계좌 `PENDING`, 연결된 MTS 회원 ID가 MTS 조회 결과의 bigint ID와 일치 |
| Issuer 사용자·기업·사업 | `demo92_issuer`, WattON 데모, WattON Biz 1.0 |
| MTS 회원 | 위 계좌와 같은 회원 ID, `demo92_investor`, `INVESTOR`, `ACTIVE` |

`pnpm db:demo:local`을 다시 실행하면 각 INSERT의 추가 건수는 0이고 같은 네 행을 조회한다. 첫 조회에서 행이 없다는 오류가 나면 `db:seed:local`을 실행한다. 서비스별로 커밋하므로 중간에 연결 오류가 나면 해당 계정 설정을 고친 뒤 데모 명령을 재실행한다. 로그인 실습은 [현재 구현된 인증 API](specs/02_API_SPEC.md#현재-구현된-인증-api)를 따른다. 검증 후 **같은 폴더**에서 `pnpm infra:down`을 실행해 해당 환경을 종료한다.

## #92 최초 구축 및 dev 업그레이드 검증 결과

2026-12-02에 빈 DB와 #91까지 적용한 dev DB를 각각 새 Docker 볼륨에 구성했다. `.env.example`에서 만든 로컬 설정과 Docker 안의 클라이언트를 사용했다.

| 항목 | 실측 |
|---|---|
| 개발 환경 | `check-env` 5개 항목 통과 |
| 빈 DB 마이그레이션 | 15개 적용·검증 성공, 마지막 버전 `20261201133256`. 재실행 시 추가 적용 0건 |
| dev DB 증분 적용 | 기존 3개 버전에 신규 12개 적용. 기존 MTS 회원과 투자자 프로필의 모든 컬럼 및 연결 보존 |
| 테이블 | Broker 65개, Issuer 12개, MTS 5개. Flyway 이력 1개 별도 |
| 로컬 시드 | 직원 1행 및 업무 데모 13행(Broker 7, Issuer 4, MTS 2) 추가. 서비스별 조회 결과는 위 표와 일치 |
| 데모 재실행 | 업무 데모 13개 INSERT 모두 추가 0행, 조회 결과 동일 |

## 변경과 오류 대응

새 변경은 `pnpm db:new create_example_table`으로 추가한다. UTC 버전이 최신 기존 버전보다 큰지 확인한 다음 격리 DB에서 migrate·validate한다. 환경 변수 누락은 루트 .env를 확인하고, DB 인증 오류는 기존 볼륨을 초기화할 때 사용한 계정과 비교한다. 권한 오류는 로그인 계정과 객체별 GRANT를 먼저 확인한다. 체크섬 오류가 나면 적용 당시의 파일과 브랜치를 대조해 원본을 복구한다. 스키마 보완은 새 버전으로 진행한다. 실패 진단에는 db:info와 PostgreSQL 오류의 제약 이름을 사용한다.

[ERD와 서비스 간 참조](specs/01_ERD.md) · [API 명세](specs/02_API_SPEC.md) · [상태와 전이](specs/03_STATUS_CODE.md) · [오류 코드](specs/04_ERROR_CODE.md) · [블록체인 우선순위](specs/05_BLOCKCHAIN_PRIORITY_API.md) · [팀원 1](specs/06_TEAM_1_API.md) · [팀원 2](specs/06_TEAM_2_API.md) · [팀원 3](specs/06_TEAM_3_API.md) · [DB 데이터 사전](specs/07_DB_DICTIONARY.md)
