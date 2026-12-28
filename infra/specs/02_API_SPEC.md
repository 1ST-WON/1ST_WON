# 전체 API 명세

첨부 v2의 API 및 업무 분담에 #92 전송 정책을 반영했다. 실행 중인 인증 계약은 아래 표를, Broker 인증의 전환 목표는 #174 절을 따른다.

## 현재 구현된 인증 API

아래 표는 현재 로컬 서버에서 호출할 수 있는 경로다. Issuer·MTS의 일부 상세 항목에 남은 v2 세션 방식은 별도 설계안이다.

| 서비스 (기본 포트) | 실제 경로 | 성공 응답 |
|---|---|---|
| Issuer (8081) | `POST /api/v1/issuer/auth/register` | 201 · `userId`(문자열), `loginId` |
| Issuer (8081) | `POST /api/v1/issuer/auth/login` | 200 · `accessToken`, `expiresAt`. 브라우저 요청에는 Refresh Token 쿠키 발급 |
| Issuer (8081) | `POST /api/v1/issuer/auth/refresh` | 200 · 새 `accessToken`, `expiresAt` 및 Refresh Token 쿠키 교체 (CEO-043) |
| Issuer (8081) | `GET /api/v1/issuer/auth/me` | 200 · `userId`(문자열), `role`, `status` |
| Broker (8082) | `POST /api/v1/broker/auth/login` | 200 · `accessToken`, `expiresAt`. 브라우저 요청에는 Refresh Token 쿠키 발급 |
| Broker (8082) | `POST /api/v1/broker/auth/refresh` | 200 · 새 `accessToken`, `expiresAt` 및 Refresh Token 쿠키 교체 |
| Broker (8082) | `GET /api/v1/broker/auth/me` | 200 · `userId`(문자열), `role`, `status` |
| Issuer | `POST /api/v1/issuer/auth/logout` | 204 · 클라이언트가 Access Token을 비우고 백엔드가 브라우저 Refresh Token을 폐기 |
| Broker (8082) | `POST /api/v1/broker/auth/logout` | 204 · 클라이언트가 Access Token을 비우고 백엔드가 브라우저 Refresh Token을 폐기 |
| MTS (8083) | `POST /api/v1/mts/auth/register` | 201 · `userId`, `investorId`, `status` |
| MTS (8083) | `POST /api/v1/mts/auth/login` · `POST /api/v1/mts/auth/logout` | 로그인 200 · `accessToken`, `expiresAt`. 로그아웃 204 |
| MTS (8083) | `GET /api/v1/auth/me` | 200 · `userId`(문자열), `role`, `status` |
| MTS (8083) | `POST /api/v1/mts/auth/passkeys/registration/options` · `POST /api/v1/mts/auth/passkeys/registration/verify` | Bearer 필수 · 등록 옵션 200 · 등록 완료 204 |
| MTS (8083) | `POST /api/v1/mts/auth/passkeys/authentication/options` · `POST /api/v1/mts/auth/passkeys/authentication/verify` | 공개 · 로그인 옵션 200 · 로그인 완료 200 |

로그인 본문은 `loginId`, `password`다. 보호 API에는 `Authorization: Bearer <accessToken>`을 사용한다. [Issuer 컨트롤러](../../backend/issuer/src/main/java/com/woncoin/issuer/auth/controller/AuthController.java) · [Broker 컨트롤러](../../backend/broker/src/main/java/com/woncoin/broker/auth/controller/AuthController.java) · [현재 인증 오류와 v2 오류 코드](04_ERROR_CODE.md)

## MTS 패스키

- 옵션 요청에는 본문이 없다. 200 응답으로 `{ requestId, publicKey }`를 받는다. `requestId`는 일회용 UUID, `publicKey`는 WebAuthn 등록 또는 로그인 옵션이다. 요청 유효기간은 5분이다.
- 검증 요청 본문은 `{ requestId, credential }`이다. `credential`은 브라우저 WebAuthn 자격증명 JSON이다. 등록은 같은 로그인 사용자가 요청한 옵션으로 진행한다. 로그인 성공 응답은 비밀번호 로그인과 같은 `accessToken`, `expiresAt`이다.
- 기기 사용자 확인이 필요하다. 만료·재사용·검증 실패는 401 `PASSKEY-001`, 등록에 필요한 로그인 인증이 없으면 401, 비활성 계정은 403 `AUTH-002`다. 환경 설정이 꺼져 있으면 503 `PASSKEY-002`다.
- 로컬 기본 Origin은 `http://localhost:3003`이다. 배포에서는 `MTS_PASSKEY_RP_ID`와 `MTS_PASSKEY_ORIGIN`으로 HTTPS 호스트와 Origin을 지정한다. 두 값이 모두 비어 있으면 배포 환경에서 패스키는 꺼진다.

## Broker 토큰 갱신 전환 (#174)

브라우저는 Broker 웹과 같은 출처의 `/api`를 호출하고 Vite 또는 Nginx가 Spring Boot(8082)로 전달한다. 이 구성은 3102 포털 서버와 `portal_session` 쿠키를 사용하지 않는다.

| 동작 | 전환 계약 |
| --- | --- |
| 로그인 | `POST /api/v1/broker/auth/login`은 기존 요청 필드를 받고 `accessToken`, `expiresAt`을 반환한다. 백엔드는 Refresh Token을 `HttpOnly` 쿠키로 발급한다. |
| 갱신 | `POST /api/v1/broker/auth/refresh`는 Refresh Token 쿠키로 새 Access Token과 만료 시각을 발급하고 쿠키를 교체한다. 이전 Refresh Token은 무효화한다. |
| 보호 요청 | 프런트는 Access Token을 메모리에 보관하고 `Authorization: Bearer`로 전송한다. `GET /api/v1/broker/auth/me`도 같은 방식으로 호출한다. |
| 로그아웃 | `POST /api/v1/broker/auth/logout`은 Refresh Token을 폐기하고 쿠키를 지운다. 프런트는 메모리의 Access Token을 비운다. |

- 두 토큰을 `sessionStorage` 또는 `localStorage`에 보관하지 않는다. 화면 초기 진입과 새로고침 시 갱신 요청으로 인증을 복원한다.
- Access Token 만료 시 프런트는 동시에 실패한 요청을 한 번의 갱신으로 모은다. 갱신 성공 후 만료로 거절된 요청을 한 번 재시도하며 기존 `Idempotency-Key`, 화면과 입력을 유지한다. Refresh Token이 만료·폐기되면 재로그인을 안내한다.
- Access Token 수명은 1시간이다. Refresh Token은 최초 로그인부터 최대 8시간 유효하며 갱신 시 최초 만료 시각을 유지한다.
- 브라우저 인증은 `X-Broker-Auth: browser` 헤더를 사용한다. 갱신과 Refresh Token 쿠키를 사용하는 로그아웃에는 이 헤더가 필요하다. 쿠키는 `Secure`, `HttpOnly`, `SameSite=Strict`이며 경로는 `/api/v1/broker/auth`다.
- Broker OpenAPI에 갱신 경로를 별도 등록한다. 아래 Broker 60개 집계는 v2 업무 목록 기준이다.

## 서명과 재처리

Owner 1명당 Operator 1명이며 Broker 업무 서명에는 단일 Operator 계정을 사용한다. Owner 승인은 사람이 서명하고 매도 위임 승인에는 해당 투자자의 데모 계정을 사용한다.

팀원 2의 공통 전송 모듈은 업무 요청을 먼저 저장한다. 같은 서명 주소의 이전 제출 상태와 nonce 반영 여부를 확인하고 거래 초안을 만들 때 RPC의 `pending` nonce를 조회한다. 서명 완료 후 계산한 tx hash를 시도에 저장하고 커밋한 뒤 RPC에 전송한다. 다른 종목이나 업무도 같은 서명 주소를 사용하면 동일한 순서를 따른다.

팀원 3은 제출 결과가 불명확하면 기존 tx hash·nonce·업무 작업 키로 같은 시도를 조회한다. 영수증·예상 이벤트·확정 블록을 검증한 뒤 대사한다. 체인 성공 뒤 DB 반영이 실패하면 DB 반영만 재처리한다. 이 동작은 후속 백엔드 구현의 검수 기준이다.

CEO-024의 지급 요청자는 발행 기업 ID(uuid)로 기록한다. 요청자의 소속 기업을 Issuer에서 확인한다.

1ST_WON 전체 API 명세 v2 기존 97개 유지 및 신규 API 추가. 추가 경로 및 인증 방식은 설계 제안. Issuer 35개, Broker 60개, MTS 29개, Blockchain 14개 (총 138개).

## v2 설계 공통 계약

- 모든 경로는 /api/v1 포함, 서비스별 호스트 구분. Blockchain은 broker 내부 Java 인터페이스이며 분리 배포 시에만 내부 HTTP로 노출. JSON camelCase, UUID/ID·좌수·원 화·주소·해시는 문자열(세 서비스의 사용자 ID는 bigint의 문자열 표현), 시각 ISO 8601 UTC, boolean/페이지 정수는 JSON 원시 타입. ?는 선택/미산출 nullable, []는 배열. 목록 GET은 page(0 이상), size(1~100)와 items,page,size,totalCount. 단건 GET은 path ID만 사용하며 원본의 status? 등은 목록 필터로 제한.
- Broker 인증 전환은 [#174 설계](#broker-토큰-갱신-전환-174)를 따른다. Issuer·MTS의 별도 v2 세션 설계안에는 쿠키, 유휴 만료, CSRF 검증, 로그인 시 세션 회전이 포함된다. 로그인·가입·로그아웃과 Broker 토큰 갱신에는 업무 멱등 키를 적용하지 않는다. Broker 직원은 사전 등록하며 공개 가입은 없다. 내부 호출은 서비스 인증과 호출자 권한을 사용한다.
- 업무 상태 변경 POST는 Idempotency-Key 필요. 동일 주체·route·key·본문은 기존 결과 반환; 변경 본문 409. 업무 고유 제약 별도. 202는 요청이 접수되어 저장됐음을 나타낸다. 업무 완료 여부는 응답의 업무 상태로 확인한다. 후속 조회 경로는 Location 헤더로 제공하는 것을 기본으로 한다. 헤더를 반환하지 않는 API는 개별 명세에서 재조회 방법 또는 응답 본문으로 확인할 결과를 명시한다. 신규 리소스 201, GET/동기 명령 200, logout 204. 공통 실패 400/401/403/404/409/422/429/500/503(상세는 [오류 코드](04_ERROR_CODE.md)). 비동기 실패는 failureCode. 업무 상태는 03_STATUS_CODE.md.
- 서버는 수량·가격·상태·계좌 소유권을 재검증; 본문에서 임의 주소/키/역할을 받지 않는다. 원화는 PostgreSQL, 좌수 권리는 Sepolia(11155111), Owner 수동 배포·승인, Operator 업무 실행. Owner 개인키 서버 전달 금지. 투자자 데모 키는 서버 보안 설정으로 제한하고 고객 지갑 UI 없음. OCR/실제 거래소 매칭 엔진 제외.
- 개별 API 성공 코드는 제안이며 비동기 처리 여부가 실제 구현과 다르면 문서와 함께 변경. 공통 오류 외 업무 오류는 도메인 코드 적용. 목록 필드는 items 요소 기준. 배열 객체 세부 DTO 및 실제 ABI 검증은 착수 전 확인.

## Issuer (38개)

| ID | Method | 경로 | 기능 | 개발 담당 | 우선순위 |
|---|---|---|---|---|---|
| CEO-001 | GET | /api/v1/companies/{companyId}/registration | 소속 기업의 승인·반려 상태와 사유를 확인합니다. | Issuer | P2 |
| CEO-002 | POST | /api/v1/projects | 승인된 기업의 신규 사업과 자금 사용 목적을 등록합니다. | Issuer | P2 |
| CEO-003 | POST | /api/v1/projects/{id}/documents | 사업 심사에 사용할 증빙 파일을 올리고 버전을 부여합니다. | Issuer | P2 |
| CEO-004 | GET | /api/v1/projects | 소속 기업의 사업을 조회하며 companyId로 기업을 선택할 수 있습니다. | Issuer | P2 |

| ID | Method | 경로 | 기능 | 개발 담당 | 우선순위 |
|---|---|---|---|---|---|
| CEO-005 | GET | /api/v1/projects/{id} | 특정 사업의 진행 상태와 연결된 공모·증권을 확인합니다. | Issuer | P2 |
| CEO-006 | POST | /api/v1/projects/{id}/review-requests | 제출된 증빙을 기준으로 증권사에 사업 심사를 | Issuer | P2 |
| CEO-007 | GET | /api/v1/projects/{id}/reviews | 사업 심사 결과와 승인·반려·보완 사유를 확인합니다. | Issuer | P2 |
| CEO-008 | GET | /api/v1/projects/{id}/valuations | 증권사가 기록한 모의 가치평가 결과를 확인합니다. | Issuer | P2 |
| CEO-009 | POST | /api/v1/projects/{id}/issuance-applications | 심사를 통과한 사업의 증권 발행을 신청합니다. | Issuer | P2 |
| CEO-010 | GET | /api/v1/projects/{id}/contracts | 증권사가 제시한 투자계약 조건과 현재 버전을 확인합니다. | Issuer | P2 |
| CEO-011 | POST | /api/v1/contracts/{id}/acceptances | 확인한 버전의 투자계약에 발행인이 동의합니다. | Issuer | P2 |
| CEO-012 | GET | /api/v1/offerings/{id} | 공모 일정·가격·목표 좌수와 청약 진행 상황을 확인합니다. | Issuer | P2 |
| CEO-013 | GET | /api/v1/offerings/{id}/subscription-trends | 날짜별 누적 청약 좌수와 금액을 확인합니다. | Issuer | P2 |
| CEO-014 | GET | /api/v1/offerings/{id}/allocation-results | 모집 성립 여부와 최종 배정·유효 납입 집계를 확인합니다. | Issuer | P1 |
| CEO-015 | GET | /api/v1/securities/{id}/issuance-results | 온체인 발행과 고객계좌부 대사 완료 여부를 확인합니다. | Issuer | P1 |
| CEO-016 | GET | /api/v1/securities/{id}/funding-settlements | 기업에 지급될 조달금과 수수료·지급 상태를 확인합니다. | Issuer | P1 |
| CEO-017 | GET | /api/v1/securities/{id}/overview | 발행한 종목의 유통 중인 좌수와 생애주기 상태를 한눈에 확인합니다. | Issuer | P1 |
| CEO-018 | GET | /api/v1/securities/{id}/rights-summary | 종목의 확정 권리자 수와 권리 보유량을 집계로 확인합니다. | Issuer | P1 |
| CEO-019 | GET | /api/v1/securities/{id}/rights-events | 발행·이전·소멸에 따른 권리 수량 변경 이력을 집계로 확인합니다. | Issuer | P1 |
| CEO-020 | GET | /api/v1/securities/{id}/trading-summary | 매매 체결 수량과 실제 권리 이전이 확정된 수량을 비교합니다. | Issuer | P1 |
| CEO-021 | POST | /api/v1/projects/{id}/performance-reports | 사업 실적과 관련 증빙을 증권사에 제출합니다. | Issuer | P2 |
| CEO-022 | GET | /api/v1/projects/{id}/performance-reports | 제출한 실적 보고서의 검토 상태와 결과를 확인합니다. | Issuer | P2 |
| CEO-023 | GET | /api/v1/securities/{id}/distributions | 회차별 분배 기준일과 지급 예정·완료 금액을 확인합니다. | Issuer | P2 |
| CEO-024 | POST | /api/v1/distributions/{id}/payout-requests | 확정된 분배 회차에 대해 모의 지급 처리를 요청합니다. | Issuer | P2 |
| CEO-025 | GET | /api/v1/securities/{id}/closeout | 사업 최종 정산과 토큰증권 전량 소각 결과를 확인합니다. | Issuer | P1 |

| ID | Method | 경로 | 기능 | 개발 담당 | 우선순위 |
|---|---|---|---|---|---|
| CEO-026 | POST | /api/v1/issuer/auth/register | 회원가입 | Issuer | P0 |
| CEO-027 | POST | /api/v1/issuer/auth/login | 로그인 | Issuer | P0 |
| CEO-028 | POST | /api/v1/issuer/auth/logout | 로그아웃 | Issuer | P0 |
| CEO-029 | GET | /api/v1/issuer/auth/me | 현재 사용자 조회 | Issuer | P0 |
| CEO-030 | POST | /api/v1/companies | 기업 등록 | Issuer | P2 |
| CEO-031 | POST | /api/v1/companies/{companyId}/documents | 기업 증빙 등록 | Issuer | P2 |
| CEO-032 | POST | /api/v1/projects/{id}/review-supplements | 보완 자료 제출 | Issuer | P2 |
| CEO-039 | POST | /api/v1/companies/{companyId}/registration-requests | 반려된 기업의 승인 재신청 | Issuer | P2 |
| CEO-040 | POST | /api/v1/contracts/{id}/rejections | 확인한 버전의 투자계약을 발행인이 거절합니다. | Issuer | P2 |
| CEO-041 | GET | /api/v1/companies | 내 소속 기업 목록을 확인합니다. | Issuer | P2 |
| CEO-042 | GET | /api/v1/projects/{id}/documents | 사업에 올린 증빙 목록을 최신 순으로 확인합니다. | Issuer | P2 |
| CEO-043 | POST | /api/v1/issuer/auth/refresh | Refresh Token 쿠키로 Access Token을 갱신합니다. | Issuer | P0 |
| CEO-044 | GET | /api/v1/companies/{companyId}/documents | 기업에 올린 증빙 목록을 최신 순으로 확인합니다. | Issuer | P2 |

### CEO-001 · GET /api/v1/companies/{companyId}/registration

- 서비스/담당: Issuer / Issuer · P2 · v1
- 목적: 소속 기업의 승인·반려 상태와 사유를 확인합니다.
- 요청: 경로 companyId(UUID)
- 응답: companyId(UUID 문자열), status(PENDING·APPROVED·REJECTED), reason(반려 사유, 없으면 null), updatedAt(상태가 마지막으로 바뀐 시각 `companies.status_changed_at`, ISO 8601 UTC)
- 성공 HTTP: 200
- 처리/요구사항 근거: 소속 기업만 · CEO-004. 요청자 존재·ACTIVE → 멤버 확인 → 조회. 승인 결과는 Broker 편지(`COMPANY_REGISTRATION_DECIDED`)로 받아 Issuer에 저장한 값이라 Broker가 멈춰 있어도 응답한다(ADR-92). 읽기 전용, 잠금 없음.
- 오류: 400 COMMON-001(companyId 형식), 401 AUTH-003·004·005, 403 AUTH-002(비활성 계정), 404 COMMON-004(멤버가 아닌 기업·없는 기업, 본문은 같고 instance만 다름). 오류 코드는 [04_ERROR_CODE](04_ERROR_CODE.md)의 "현재 구현" 표 기준이다.

### CEO-002 · POST /api/v1/projects

- 서비스/담당: Issuer / Issuer · P2 · v1
- 목적: 승인된 기업의 신규 사업과 자금 사용 목적을 등록합니다.
- 요청: companyId(UUID), name(공백이 아닌 1~100자), summary·fundingPurpose(공백이 아닌 1~2000자, 문자열 필드에 NUL 문자 불가), businessCost(원 단위 양의 정수 문자열, `^[1-9][0-9]{0,18}$`, JSON 숫자 불가). Idempotency-Key 헤더 필수(1~255자).
- 응답: projectId(UUID 문자열), status
- 성공 HTTP: 201
- 처리/요구사항 근거: 승인 기업의 사업 등록 · CEO-006. 요청자가 companyId 기업의 멤버이고 기업이 APPROVED일 때만 DRAFT로 저장한다. 처리 순서는 사용자 행 잠금·상태 → 멤버 확인 → 멱등 처리 → (새 요청만) 기업 승인 확인 → 저장이다. 기업 상태는 공유 잠금으로 읽어 커밋 전 승인 취소를 막는다. 멤버에서 빠진 뒤의 재요청은 본문과 관계없이 404이고, 처음 201 뒤 기업이 반려돼도 같은 키·본문 재요청은 처음 결과를 돌려준다. 거절된 요청은 멱등 기록에 남기지 않는다.
- 오류: 400 COMMON-001(입력값·멱등 키), 401 AUTH-003·004·005, 403 AUTH-002(비활성 계정), 404 COMMON-004(멤버가 아닌 기업·없는 기업, 같은 본문), 409 COMMON-006(같은 멱등 키에 다른 본문), 415 COMMON-002(JSON이 아닌 요청 형식), 422 COMMON-007(기업이 PENDING·REJECTED). 오류 코드는 [04_ERROR_CODE](04_ERROR_CODE.md)의 "현재 구현" 표 기준이다.

### CEO-003 · POST /api/v1/projects/{id}/documents

- 서비스/담당: Issuer / Issuer · P2 · v1
- 목적: 사업 심사에 사용할 증빙 파일을 올리고 버전을 부여합니다.
- 요청: 경로 id(UUID), multipart/form-data 파트 file(파일 1개), documentType(BUSINESS_PLAN·COST_ESTIMATE·CONTRACT·OTHER). Idempotency-Key 헤더 필수(1~255자).
- 입력 규칙: 파일 정책과 documentType 규칙은 CEO-031과 같다(허용 값만 다르다).
- 응답: documentId(UUID 문자열), documentType, version(정수), uploadedAt(ISO 8601 UTC)
- 성공 HTTP: 201
- 처리/요구사항 근거: 증빙 버전과 저장소 참조 · CEO-007. 사업이 DRAFT·SUPPLEMENT_REQUIRED·REJECTED일 때만 받는다. REJECTED는 새 서류를 올려 새 심사로 다시 신청(CEO-006)하기 위해서다. 업로드는 사업 상태를 바꾸지 않는다. 처리 순서는 CEO-031과 같다. 사전 확인은 사용자 존재·상태와 소속(사업이 있고 요청자가 그 기업의 멤버)만 본다. 사업 상태는 저장 트랜잭션의 멱등 처리 뒤 새 요청에서만 본다. 이때 사업 행을 FOR NO KEY UPDATE로 잠그면서 상태를 읽는다. 그래서 처음 201 뒤 사업이 제출돼도 같은 키·같은 파일 재요청은 처음 결과(201)를 돌려주고, 상태가 맞지 않는 새 요청은 업로드한 뒤 422이며 올린 파일은 정리한다. version은 같은 사업·같은 documentType마다 0부터 1씩 오른다. object_ref는 project-documents/{uuid}.{pdf|jpg|png}다.
- 오류: 400 COMMON-001(파일·documentType·멱등 키·id 형식), 401 AUTH-003·004·005, 403 AUTH-002(비활성 계정), 404 COMMON-004(없는 사업·멤버가 아닌 기업의 사업, 본문은 같고 instance만 다름), 409 COMMON-006(같은 멱등 키에 다른 대상·documentType·파일), 415 COMMON-002(multipart가 아닌 요청), 422 COMMON-007(새 요청인데 사업이 DRAFT·SUPPLEMENT_REQUIRED·REJECTED가 아님. 같은 키 재요청은 처음 결과), 500 COMMON-999(저장소 설정 오류 등), 503 COMMON-009(저장소 일시 장애). 오류 코드는 [04_ERROR_CODE](04_ERROR_CODE.md)의 "현재 구현" 표 기준이다.

### CEO-042 · GET /api/v1/projects/{id}/documents

- 서비스/담당: Issuer / Issuer · P2 · v2 추가
- 목적: 사업에 올린 증빙 목록을 최신 순으로 확인합니다.
- 요청: 경로 id(UUID)
- 응답: { items[{documentId(UUID 문자열), documentType(BUSINESS_PLAN·COST_ESTIMATE·CONTRACT·OTHER), version(정수), uploadedAt(ISO 8601 UTC)}] }. 페이지를 나누지 않고 전부 준다(같은 documentType의 이전 버전 포함)
- 성공 HTTP: 200
- 처리/요구사항 근거: 요청자 존재·ACTIVE → 사업 조회 → 멤버 확인(CEO-005와 같은 소속 확인) → 조회. 정렬은 uploadedAt 내림차순, 같으면 documentId 오름차순이다. object_ref·checksum·업로더는 응답에 넣지 않는다. 원본 파일명은 저장하지 않으므로(CEO-003) 응답에도 없다. 읽기 전용, 잠금 없음.
- 오류: 400 COMMON-001(id 형식), 401 AUTH-003·004·005, 403 AUTH-002(비활성 계정), 404 COMMON-004(없는 사업·멤버가 아닌 기업의 사업, 본문은 같고 instance만 다름). 오류 코드는 [04_ERROR_CODE](04_ERROR_CODE.md)의 "현재 구현" 표 기준이다.

### CEO-044 · GET /api/v1/companies/{companyId}/documents

- 서비스/담당: Issuer / Issuer · P2 · v2 추가
- 목적: 기업에 올린 증빙 목록을 최신 순으로 확인합니다. 새로고침 후에도 올린 서류를 보여 주려는 것이다.
- 요청: 경로 companyId(UUID)
- 응답: { items[{documentId(UUID 문자열), documentType(BUSINESS_REGISTRATION·CORPORATE_REGISTRY·FINANCIAL_STATEMENT·OTHER), version(정수), uploadedAt(ISO 8601 UTC)}] }. 페이지를 나누지 않고 전부 준다(같은 documentType의 이전 버전 포함)
- 성공 HTTP: 200
- 처리/요구사항 근거: 요청자 존재·ACTIVE → 멤버 확인(CEO-001과 같은 소속 확인) → 조회. 정렬은 uploadedAt 내림차순, 같으면 documentId 오름차순이다. object_ref·checksum·업로더·원본 파일명은 응답에 넣지 않는다. 읽기 전용, 잠금 없음.
- 오류: 400 COMMON-001(companyId 형식), 401 AUTH-003·004·005, 403 AUTH-002(비활성 계정), 404 COMMON-004(없는 기업·멤버가 아닌 기업, 본문은 같고 instance만 다름). 오류 코드는 [04_ERROR_CODE](04_ERROR_CODE.md)의 "현재 구현" 표 기준이다.

### CEO-041 · GET /api/v1/companies

- 서비스/담당: Issuer / Issuer · P2 · v2 추가
- 목적: 내 소속 기업 목록을 확인합니다.
- 요청: 쿼리 page?(0 이상, 기본 0), size?(1~100, 기본 20). 입력 규칙은 CEO-004의 page·size와 같다
- 응답: { items[{companyId, name, status(PENDING·APPROVED·REJECTED)}], page, size, totalCount }
- 성공 HTTP: 200
- 처리/요구사항 근거: 요청자가 ACTIVE인지 확인한 뒤 요청자가 멤버인 기업만 ID 오름차순으로 페이징한다. 다른 사람의 기업은 items와 totalCount 모두에서 빠지고, 소속이 없으면 빈 목록이다. 읽기 전용, 잠금 없음.
- 오류: 400 COMMON-001(page·size 형식·범위), 401 AUTH-003·004·005, 403 AUTH-002(비활성 계정). 오류 코드는 [04_ERROR_CODE](04_ERROR_CODE.md)의 "현재 구현" 표 기준이다.

### CEO-004 · GET /api/v1/projects

- 서비스/담당: Issuer / Issuer · P2 · v1
- 목적: 소속 기업의 사업을 조회하며 companyId로 기업을 선택할 수 있습니다.
- 요청: 쿼리 companyId?(UUID), status?(ProjectStatus 값만, 대소문자 구분), page?(0 이상, 기본 0), size?(1~100, 기본 20)
- 제한: page × size가 2147483647(Integer.MAX_VALUE)을 넘으면 400 COMMON-001
- 입력 규칙: 쿼리 파라미터에서만 읽고 같은 이름의 HTTP 헤더는 무시한다. 빈 값(companyId=, page=, size=, status=)은 지정하지 않은 것과 같다(기본값 0·20, 필터 없음). 앞뒤 공백을 지우지 않아 공백이 섞인 값(" DRAFT", " 1")은 400이다. page·size는 부호 없는 10진수만 받는다(+1, 01 불가). 같은 이름이 두 번 이상 오면 400이다
- 응답: { items[{projectId, name, status, offeringId, securityId}], page, size, totalCount }. offeringId·securityId는 Broker 연결 통보(`PROJECT_OFFERING_LINKED`·`PROJECT_SECURITY_ISSUED`)로 저장한 값이고 받기 전에는 null
- 성공 HTTP: 200
- 처리/요구사항 근거: 자기 사업 목록·상세 · CEO-010. 요청자가 ACTIVE인지 확인한 뒤, 요청자가 멤버인 모든 기업의 사업을 페이징한다(company_id IN 요청자의 company_members). companyId를 보내면 사용자 확인 다음에 그 기업의 멤버인지 확인하고(CEO-001과 같은 소속 확인), 소속 조건과 기업 조건을 함께 적용한다. 멤버가 아닌 기업과 없는 기업은 존재 여부를 숨기려고 같은 404 COMMON-004다(같은 본문). totalCount도 같은 조건으로 센다. 쿼리는 사용자 확인 1회, (companyId가 있으면) 소속 확인 1회, 목록 1회, 필요하면 카운트 1회다(가져온 행이 size보다 적으면 카운트를 생략한다. 단, 첫 페이지가 아닌데 0건이면 카운트한다). 남의 기업 사업은 items와 totalCount 모두에서 빠지고, 소속 기업이 없으면 빈 목록이다. 정렬은 created_at 내림차순(최근 등록 먼저), 같으면 id 오름차순이다(ADR-92). ADR-92 마이그레이션 전 사업은 created_at이 모두 같아 id 순이다. 읽기 전용, 잠금 없음.
- 오류: 400 COMMON-001(companyId가 UUID 형식이 아님, status가 ProjectStatus 값이 아님, page 음수·정수 아님, size 1~100 밖·정수 아님, page × size가 Integer.MAX_VALUE 초과, 공백이 섞인 값, 같은 이름 중복), 401 AUTH-003·004·005(AUTH-004는 토큰의 사용자가 없을 때 포함), 403 AUTH-002(비활성 계정), 404 COMMON-004(companyId가 멤버가 아닌 기업·없는 기업, 같은 본문). 오류 코드는 [04_ERROR_CODE](04_ERROR_CODE.md)의 "현재 구현" 표 기준이다.

### CEO-005 · GET /api/v1/projects/{id}

- 서비스/담당: Issuer / Issuer · P2 · v1
- 목적: 특정 사업의 진행 상태와 연결된 공모·증권을 확인합니다.
- 요청: 경로 id(UUID)
- 응답: projectId, companyId, name, summary, fundingPurpose, businessCost(원 단위 정수 문자열), status, offeringId, securityId, issuanceApplicationId. offeringId·securityId는 Broker 연결 통보(`PROJECT_OFFERING_LINKED`·`PROJECT_SECURITY_ISSUED`)로 저장한 값이고 받기 전에는 null
- issuanceApplicationId: 지금 발행 신청 ID(CEO-009에서 저장). 신청 전이거나 반려·취소(계약 거절 포함) 결과를 받아 신청이 해제되면 null
- 성공 HTTP: 200
- 처리/요구사항 근거: 자기 사업 목록·상세 · CEO-010. 요청자가 ACTIVE인지 확인한 뒤 사업을 조회하고, 요청자가 그 사업 기업의 멤버인지 확인한다. 없는 사업과 멤버가 아닌 기업의 사업은 같은 404로 존재 여부를 숨긴다. 본문은 같고 instance에는 각 요청 경로가 들어간다. 읽기 전용, 잠금 없음.
- 오류: 400 COMMON-001(id가 UUID 형식이 아님), 401 AUTH-003·004·005(AUTH-004는 토큰의 사용자가 없을 때 포함), 403 AUTH-002(비활성 계정), 404 COMMON-004(없는 사업·멤버가 아닌 기업의 사업, 본문은 같고 instance에는 각 요청 경로). 오류 코드는 [04_ERROR_CODE](04_ERROR_CODE.md)의 "현재 구현" 표 기준이다.

### CEO-006 · POST /api/v1/projects/{id}/review-requests

- 서비스/담당: Issuer / Issuer · P2 · v1
- 목적: 제출된 증빙을 기준으로 증권사에 사업 심사를 요청합니다.
- 요청: 경로 id(UUID), documentIds(UUID 배열, 1~100개, 중복·null 원소 불가). Idempotency-Key 헤더 필수(1~255자).
- 응답: reviewId(UUID 문자열, Issuer가 만든 심사 ID), status(SUBMITTED)
- 성공 HTTP: 202
- 처리/요구사항 근거: 필수 증빙과 상태 확인, 증권사 심사 접수 · CEO-011. 사업이 DRAFT·REJECTED일 때만 받는다. **임시 규칙**: 필수 증빙 종류가 정해지기 전까지 증빙은 1개 이상이면 되고 종류는 보지 않는다. 모든 documentId가 이 사업의 증빙이어야 한다(다른 사업의 증빙과 없는 ID는 같은 422 본문). 처리 순서: 사용자 행 잠금·상태 → 사업 있음·멤버 → 멱등 처리 → (새 요청만) 사업 행 잠금·상태 → 증빙 확인 → status=SUBMITTED, current_review_id=새 reviewId, current_review_sequence=0 → `PROJECT_REVIEW_REQUESTED` 편지 저장(업무 저장과 한 트랜잭션, ADR-93). 202는 "접수됨"이고 심사 결과는 Broker 편지로 나중에 바뀐다. 반려된 사업은 새 reviewId로 다시 요청한다. 거절된 요청은 멱등 기록·편지를 남기지 않는다.
- 오류: 400 COMMON-001(id·documentIds 형식·개수·중복, 멱등 키), 401 AUTH-003·004·005, 403 AUTH-002(비활성 계정), 404 COMMON-004(멤버가 아닌 기업의 사업·없는 사업), 409 COMMON-006(같은 멱등 키에 다른 본문), 415 COMMON-002, 422 COMMON-007(사업이 DRAFT·REJECTED가 아님, 이 사업의 증빙이 아닌 ID). 오류 코드는 [04_ERROR_CODE](04_ERROR_CODE.md)의 "현재 구현" 표 기준이다.

### CEO-007 · GET /api/v1/projects/{id}/reviews

- 서비스/담당: Issuer / Issuer · P2 · v1
- 목적: 사업 심사 결과와 승인·반려·보완 사유를 확인합니다.
- 요청: 쿼리 page?(0 이상, 기본 0), size?(1~100, 기본 20). 입력 규칙과 page × size 제한은 CEO-004와 같다(쿼리에서만 읽고 같은 이름 헤더와 !·_ 접두사 파라미터는 무시, 빈 값은 기본값, 부호 없는 10진수만, 공백이 섞이거나 같은 이름이 두 번 이상 오면 400)
- 응답: { items[{reviewId, status, reason?, decidedAt?}], page, size, totalCount }. reason·decidedAt은 그 심사의 review_actions 중 APPROVE·REJECT·REQUEST_SUPPLEMENT 마지막 행(occurred_at 기준, 같으면 review_actions.id가 큰 행) 값이고, SUBMIT만 있으면 둘 다 null이다
- 성공 HTTP: 200
- 처리/요구사항 근거: 승인·반려·보완 결과 · CEO-012. 확인 순서는 사용자 존재·ACTIVE → Issuer DB에서 사업 있음·멤버 → Broker `GET /api/v1/internal/issuer/projects/{id}/reviews`(X-Issuer-Project-Id = 경로의 사업 ID). 정렬은 마지막 결정 시각 내림차순(결정 없는 심사가 먼저), 같으면 id 오름차순. Broker 결과가 0건이면 200 빈 목록이다.
- 오류: 400 COMMON-001(id가 표준 UUID 형식이 아님·page·size 형식), 401 AUTH-003·004·005(AUTH-004는 토큰의 사용자가 없을 때 포함), 403 AUTH-002(비활성 계정), 404 COMMON-004(없는 사업·다른 기업의 사업, 같은 본문), 500 COMMON-999(Broker 설정·응답 계약 오류), 503 COMMON-009(Broker 일시 장애). Broker 응답 분류는 위 "Broker 내부 HTTP 인증"을 따른다.

### CEO-008 · GET /api/v1/projects/{id}/valuations

- 서비스/담당: Issuer / Issuer · P2 · v1
- 목적: 증권사가 기록한 모의 가치평가 결과를 확인합니다.
- 요청: 쿼리 page?(0 이상, 기본 0), size?(1~100, 기본 20). 입력 규칙과 page × size 제한은 CEO-004와 같다(쿼리에서만 읽고 같은 이름 헤더와 !·_ 접두사 파라미터는 무시, 빈 값은 기본값, 부호 없는 10진수만, 공백이 섞이거나 같은 이름이 두 번 이상 오면 400)
- 응답: { items[{valuationId, estimatedValue, status, summary}], page, size, totalCount }. status는 Broker valuations.outcome(APPROVED·REJECTED), estimatedValue는 원화 정수 문자열. estimatedValue·summary는 DB에서 NOT NULL이라 필수다
- 성공 HTTP: 200
- 처리/요구사항 근거: 모의 가치평가 결과 · CEO-014. 확인 순서는 CEO-007과 같고 Broker `GET /api/v1/internal/issuer/projects/{id}/valuations`를 부른다. 정렬은 evaluated_at 내림차순, 같으면 id 오름차순. Broker 결과가 0건이면 200 빈 목록이다.
- 오류: 400 COMMON-001(id가 표준 UUID 형식이 아님·page·size 형식), 401 AUTH-003·004·005(AUTH-004는 토큰의 사용자가 없을 때 포함), 403 AUTH-002(비활성 계정), 404 COMMON-004(없는 사업·다른 기업의 사업, 같은 본문), 500 COMMON-999(Broker 설정·응답 계약 오류), 503 COMMON-009(Broker 일시 장애). Broker 응답 분류는 위 "Broker 내부 HTTP 인증"을 따른다.

### CEO-009 · POST /api/v1/projects/{id}/issuance-applications

- 서비스/담당: Issuer / Issuer · P2 · v1
- 목적: 심사를 통과한 사업의 증권 발행을 신청합니다.
- 요청: 경로 id(UUID), reviewId(UUID), desiredQuantity(좌, 1 이상 2^256-1 이하 정수 문자열, 선행 0 불가), desiredUnitPrice(원, 1 이상 19자리 이하 정수 문자열, 선행 0 불가). 금액·수량은 JSON 문자열만 받는다(숫자면 400). Idempotency-Key 헤더 필수(1~255자).
- Issuer 연동 변경 계약: Issuer의 새 신청 폼·API는 `desiredOpensAt`·`desiredClosesAt`(ISO 8601 UTC 문자열, 시작 < 종료), `desiredMinSuccessRateBps`(JSON 정수 1~10000), `applicationReason`(앞뒤 공백 제거 후 1~2000자, NUL 불가)을 필수로 받는다. 네 필드를 기존 발행 신청 이벤트에 함께 전달한다. 이 요청 확장은 Issuer 담당자의 적용 범위다.
- 응답: applicationId(UUID 문자열, Issuer가 만든 신청 ID), status(SUBMITTED)
- 성공 HTTP: 201
- 처리/요구사항 근거: 승인 사업만 발행 신청 · CEO-015. 처리 순서: 사용자 행 잠금·상태 → 사업 있음·멤버 → 멱등 처리 → (새 요청만) 사업 행 잠금 → 사업이 APPROVED이고 reviewId가 current_review_id이며 issuance_application_id가 비어 있는지 확인 → projects.issuance_application_id=새 applicationId → `ISSUANCE_APPLICATION_SUBMITTED` 편지 저장(한 트랜잭션, ADR-93). 사업마다 현재 신청을 하나만 유지한다. 반려·취소가 반영되면 새 ID로 재신청할 수 있다. Broker는 applicationId를 같은 ID로 저장한다(아래 "Broker 담당자용 계약"). Broker 심사 결과는 `ISSUANCE_APPLICATION_DECIDED` 편지로 받는다(아래 우편함 반영 규칙).
- 반려되면 새 applicationId로 재신청: 반려 결과를 받으면 issuance_application_id가 비워져 같은 사업을 새 Idempotency-Key로 다시 신청할 수 있고, 새 applicationId로 편지를 한 통 더 보낸다. 승인 결과는 신청 ID를 유지하므로 다시 신청하면 422다.
- 오류: 400 COMMON-001(id·reviewId·수량·단가 형식, 멱등 키), 401 AUTH-003·004·005(AUTH-004는 토큰의 사용자가 없을 때 포함), 403 AUTH-002(비활성 계정), 404 COMMON-004(없는 사업·멤버가 아닌 기업의 사업), 409 COMMON-006(같은 멱등 키에 다른 본문), 415 COMMON-002, 422 COMMON-007(사업이 APPROVED가 아님, reviewId가 지금 심사가 아님, 이미 신청함). 거절된 요청은 멱등 기록·편지를 남기지 않는다.

### CEO-010 · GET /api/v1/projects/{id}/contracts

- 서비스/담당: Issuer / Issuer · P2 · v1
- 목적: 증권사가 제시한 투자계약 조건과 현재 버전을 확인합니다.
- 요청: 경로 id(UUID)
- 응답: contractId, version(정수), terms(문자열, null 허용), status(PROPOSED·ACCEPTED·SUPERSEDED·REJECTED. REJECTED는 Broker가 CEO-040 거절을 반영한 뒤), acceptedAt?. 목록이 아니라 그 사업의 현재 계약 하나다(가장 최근 발행 신청에 속한 계약 중 가장 높은 version, 아래 "Broker 담당자용 계약" ①). 거절이 반영된 뒤 재신청 전에는 거절한 계약이 REJECTED로 계속 보이고, 재신청 뒤 새 계약이 제안되기 전에는 404다. Broker는 SEC-010에서 문서 참조와 선택 계약 조건 본문을 저장한다. 본문을 등록하지 않은 계약은 terms가 null이다. Broker 내부 참조 키(terms_ref)는 응답에 넣지 않는다.
- 성공 HTTP: 200
- 처리/요구사항 근거: 모의 계약 동의, 승인 버전 고정 · CEO-016. 사업 기준 조회라 CEO-007과 같은 순서다: 사용자 존재·ACTIVE → Issuer DB에서 사업 있음·멤버 → Broker `GET /api/v1/internal/issuer/projects/{id}/contracts`(X-Issuer-Project-Id = 경로의 사업 ID). 계약이 없으면 Broker 404 → 404.
- 오류: 400 COMMON-001(id가 표준 UUID 형식이 아님), 401 AUTH-003·004·005(AUTH-004는 토큰의 사용자가 없을 때 포함), 403 AUTH-002(비활성 계정), 404 COMMON-004(없는 사업·다른 기업의 사업·계약 없음, 같은 본문), 500 COMMON-999(Broker 설정·응답 계약 오류), 503 COMMON-009(Broker 일시 장애). Broker 응답 분류는 위 "Broker 내부 HTTP 인증"을 따른다.

### CEO-011 · POST /api/v1/contracts/{id}/acceptances

- 서비스/담당: Issuer / Issuer · P2 · v1
- 목적: 확인한 버전의 투자계약에 발행인이 동의합니다.
- 요청: 경로 id(계약 UUID), version(0 이상 정수, JSON 정수 토큰만. 문자열·소수 불가). Idempotency-Key 헤더 필수(1~255자).
- 응답: contractId, version, terms(null 허용), status, acceptedAt?. 202는 "접수됨"이라 status는 확인한 그대로 PROPOSED, acceptedAt은 null이다. 동의 반영 결과는 CEO-010으로 본다.
- 성공 HTTP: 202
- 처리/요구사항 근거: 모의 계약 동의, 승인 버전 고정 · CEO-016. 처리 순서: 사용자 존재·ACTIVE → Broker `GET /api/v1/internal/issuer/contracts/{id}/project`로 계약의 사업 확인 → (트랜잭션) 사용자 행 잠금·상태 → 사업 있음·멤버 → 멱등 처리 → (새 요청만) CEO-010과 같은 Broker 조회로 현재 계약 ID가 경로 ID와 같고 PROPOSED이며 version이 같은지 확인 → `CONTRACT_ACCEPTED` 편지 저장. 사용자 확인에서 거절되면 Broker를 부르지 않는다. 같은 키 재요청은 Broker 상태가 바뀌어도 처음 응답을 돌려준다. **한계**: 보내기 전 Broker 확인은 사용자 행을 잠근 트랜잭션 안에서 하므로, Broker가 느리면 최대 연결 + 읽기 제한 시간(기본 3초 + 5초) 동안 같은 사용자의 다른 상태 변경 POST가 기다린다. 트랜잭션 전 Broker 사업 확인이 멱등 재생보다 먼저라, Broker 장애 중에는 이미 끝난 요청을 같은 키로 다시 보내도 503이다.
- 오류: 400 COMMON-001(id·version 형식, 멱등 키), 401 AUTH-003·004·005(AUTH-004는 토큰의 사용자가 없을 때 포함), 403 AUTH-002(비활성 계정), 404 COMMON-004(없는 계약·다른 기업 사업의 계약, 같은 본문), 409 COMMON-005(현재 계약이 아님·PROPOSED가 아님·version 다름), 409 COMMON-006(같은 멱등 키에 다른 본문), 415 COMMON-002, 500 COMMON-999(Broker 설정·응답 계약 오류), 503 COMMON-009(Broker 일시 장애). Broker 응답 분류는 위 "Broker 내부 HTTP 인증"을 따른다. 거절·실패한 요청은 멱등 기록·편지를 남기지 않는다.

### CEO-012 · GET /api/v1/offerings/{id}

- 서비스/담당: Issuer / Issuer · P2 · v1
- 목적: 공모 일정·가격·목표 좌수와 청약 진행 상황을 확인합니다.
- 요청: —
- 응답: offeringId, status, unitPrice, targetQuantity, opensAt?, closesAt?, subscribedQuantity, enrollmentCount. unitPrice(원)·targetQuantity·subscribedQuantity(좌)는 정수 문자열, enrollmentCount는 정수. opensAt·closesAt은 일정 확정 전 null. 집계는 청약 상태 INVALID·CANCELLED만 빼고 합산하고, enrollmentCount는 서로 다른 계좌 수다. 청약이 없으면 "0"과 0
- 성공 HTTP: 200
- 처리/요구사항 근거: 공모 조건·진행·청약 집계 · CEO-018~020. Broker 공모 프로젝트 확인 → 멤버 → Broker `GET /api/v1/internal/issuer/offerings/{id}/subscription-summary`.
- 오류: 400 COMMON-001(id 형식), 401 AUTH-003·004·005(AUTH-004는 토큰의 사용자가 없을 때 포함), 403 AUTH-002(비활성 계정), 404 COMMON-004(없는 대상·다른 기업의 사업, 같은 본문), 500 COMMON-999(Broker 설정·응답 계약 오류), 503 COMMON-009(Broker 일시 장애). 확인 순서와 Broker 응답 분류는 위 "Broker 내부 HTTP 인증"을 따른다.

### CEO-013 · GET /api/v1/offerings/{id}/subscription-trends

- 서비스/담당: Issuer / Issuer · P2 · v1
- 목적: 날짜별 누적 청약 좌수와 금액을 확인합니다.
- 요청: 쿼리 from?·to?(ISO 8601 시각), granularity?(DAY만, 대소문자 구분, 기본 DAY). from·to를 모두 주면 from < to이고 92일 이하여야 한다(아니면 Broker를 부르지 않고 400).
- 응답: { items[{bucketAt, cumulativeQuantity, cumulativeAmount}] }. bucketAt은 칸이 시작하는 한국 날짜(Asia/Seoul) 0시의 UTC 시각, 누적값은 공모 시작일부터 그 칸 끝까지 합한 좌수·원화 정수 문자열이다.
- 성공 HTTP: 200
- 처리/요구사항 근거: 개인별 데이터 없이 누적 청약 추이 조회 · CEO-021. 확인 순서는 CEO-012와 같고 Broker `GET /api/v1/internal/issuer/offerings/{id}/subscription-trends`가 칸을 만들어 준다. 칸 규칙(개인 청약 추정 방지):
  - 칸 경계는 공모 시작일(opensAt의 한국 날짜)부터 하루씩 고정하고, 끝난 날(오늘 한국 날짜 전)만 대상이다. 오늘 들어온 청약은 넣지 않는다.
  - 칸 기준은 청약 건수가 아니라 그 칸의 고유 투자자 수다. 고유 투자자는 계좌가 아니라 투자자(securities_accounts.investor_id) 기준으로, 청약 한도 집계와 같다(같은 투자자의 여러 청약·여러 계좌는 한 명). 공모 시작일부터 하루씩 앞으로만 쌓아, 쌓은 구간의 고유 투자자가 5명 이상이 되는 날 그 칸을 닫고 공개한다(bucketAt은 구간의 첫 날). 다음 칸은 그다음 날부터 새로 센다. 5명이 안 된 끝 구간은 공개하지 않는다(앞 칸과 합치지 않는다). 그래서 한 번 공개한 칸의 경계·값은 날짜가 지나도 바뀌지 않는다. 전체가 5명 미만이면 빈 목록이다. 청약이 없는 날도 구간에 포함한다. INVALID·CANCELLED는 빼고 금액은 수량 × 공모 단가다.
  - from·to는 이렇게 만든 칸 중 보여 줄 범위(bucketAt이 from 이상 to 미만)만 정하고 칸 경계·누적값을 바꾸지 않는다. 그래서 범위를 바꿔 여러 번 조회해도 차이로 한 건이 드러나지 않는다. to를 생략하면 오늘 0시(어제까지), from을 생략하면 max(공모 시작일 0시, to − 92일)로 채운다. 그래서 기본값 때문에 400이 나지 않고, 오래된 공모는 최근 92일 칸만 보인다. 92일 초과 400은 사용자가 from을 직접 줘서 범위가 92일을 넘을 때만이다(to를 생략하면 오늘 0시까지로 잰다). 공모 일정이 없거나 범위가 비면 빈 목록이다.
  - 한계: CEO-012는 실시간 총합이라, 추이의 마지막 누적값과 CEO-012를 날마다 반복해 비교하면 오늘 들어온 청약 합계의 변화가 보일 수 있다. 아직 5명이 안 된 끝 구간의 청약은 추이에 보이지 않는다.
- 오류: 400 COMMON-001(id·from·to 형식, granularity가 DAY가 아님, 직접 준 from ≥ to·92일 초과. from·to를 모두 주면 Broker 호출 전, from만 주면 Broker 호출 후), 401 AUTH-003·004·005(AUTH-004는 토큰의 사용자가 없을 때 포함), 403 AUTH-002(비활성 계정), 404 COMMON-004(없는 공모·다른 기업의 사업, 같은 본문), 500 COMMON-999(Broker 설정·응답 계약 오류), 503 COMMON-009(Broker 일시 장애). Broker 응답 분류는 위 "Broker 내부 HTTP 인증"을 따른다.

### Broker 내부 HTTP 인증

| 호출 서비스 | Broker 내부 경로 | Bearer 토큰 환경변수 | 업무 범위 확인 |
| --- | --- | --- | --- |
| MTS | `/api/v1/internal/mts/**` | `MTS_BROKER_SERVICE_TOKEN` | MTS가 투자자 JWT에서 구한 subject를 `X-Mts-User-Id`로 전달한다. Broker는 투자자 본인 계좌 범위에서 청약과 권리 소멸 이력을 처리한다. |
| Issuer | `GET /api/v1/internal/issuer/**` | `ISSUER_BROKER_SERVICE_TOKEN` | Issuer가 Broker에서 공모·종목의 프로젝트 ID를 확인한 뒤 로그인 사용자의 기업 소속을 검증한다. 검증 후 `X-Issuer-Project-Id`를 전달하고 Broker도 리소스와 프로젝트가 일치하는지 확인한다. |
| Issuer | `POST /api/v1/internal/issuer/events` | `ISSUER_BROKER_SERVICE_TOKEN` | Broker가 기업 등록 요청 편지를 인증하고 Inbox에서 중복을 제거한다. |

- 토큰은 각각 최소 32자이며 서로 다른 값을 사용한다. 각 값은 호출 서비스와 Broker에만 같은 값으로 설정한다. 로컬은 루트 `.env`, 배포는 서버 환경변수를 사용한다. `.env.example`에는 변수 이름과 빈 값만 둔다.
- Issuer는 CEO-007·008·010·012·013·014~020·022·023·025 조회와 CEO-011·024·040의 보내기 전 확인만 Broker에서 받는다. 권리 현황의 `asOf`는 대사 완료 스냅샷 시각에 적용한다. 권리 이벤트와 체결의 `from`은 포함하고 `to`는 제외한다. 공개 API에는 투자자 식별정보, 계좌, 지갑 주소를 반환하지 않는다.
- Issuer 집계 조회(CEO-012·013·014~020·023·025) 확인 순서: 사용자 존재·ACTIVE(없으면 401 AUTH-004, 비활성이면 403 AUTH-002) → Broker 프로젝트 확인 → 사업 있음 → 멤버(아니면 404 COMMON-004) → Broker 집계 조회. 사용자 확인에서 거절되면 Broker를 부르지 않는다. 없는 공모·종목, Issuer에 없는 사업, 다른 기업의 사업은 같은 404 본문이다. 계약·분배 회차 기준 보내기(CEO-011·024·040)도 같은 순서로 Broker에서 사업을 먼저 확인한다. 사업 기준 조회(CEO-007·008·010·022)는 Broker 프로젝트 확인 없이 Issuer DB로 사업·멤버를 확인한 뒤 경로의 사업 ID를 X-Issuer-Project-Id로 보내고, Broker는 헤더가 경로·리소스의 사업과 다르면 404다.
- Broker 응답 분류: 상태 코드를 먼저 분류하고 2xx일 때만 본문을 읽는다(오류 응답의 Content-Type이 깨져 있어도 상태 코드로 분류). 404는 404 COMMON-004. 401·403·400 등 404가 아닌 4xx와 리다이렉트는 토큰·요청 설정 오류라 500 COMMON-999(error 로그). 5xx·429·연결 실패·시간 초과와 2xx 헤더를 받은 뒤 본문을 읽다 난 I/O 실패·시간 초과는 503 COMMON-009(warn 로그). 본문 없음·JSON이 아닌 Content-Type·JSON 파싱 실패·필수 필드 없음은 응답 계약 오류라 500 COMMON-999. 로그와 예외 원인에는 내부 경로·상태 코드·원인 예외의 클래스 이름만 남기고 토큰과 Broker 응답 원문은 남기지 않는다.
- Issuer 집계·조회(CEO-007·008·010·012·013·014~020·022·023·025)·보내기(CEO-011·024)와 Broker `/api/v1/internal/issuer/**`의 경로 ID는 원문이 8-4-4-4-12 16진수 표준 UUID 형식일 때만 받는다("1-1-1-1-1"처럼 짧은 그룹도 400 COMMON-001, Broker를 부르지 않는다). Broker 내부 목록(reviews·valuations·distributions·performance-reports)의 page·size도 CEO-004와 같은 입력 규칙이며 어기면 400 COMMON-001이다.
- Broker 내부 목록은 서비스 토큰(401) → 경로 UUID 형식(400 COMMON-001) → 프로젝트 일치 여부(404 COMMON-004) → page·size(400 COMMON-001) 순서로 확인한다.
- Issuer의 `ISSUER_BROKER_SERVICE_TOKEN`이 없거나 32자 미만이거나 HTTP 헤더에 쓸 수 없는 문자(공백·제어 문자·비ASCII)가 있으면 Broker를 부르지 않고 500 COMMON-999다. 제한 시간은 연결 3초·읽기 5초가 기본이고 `ISSUER_BROKER_CONNECT_TIMEOUT`·`ISSUER_BROKER_READ_TIMEOUT`으로 바꾼다(값이 비면 기본값). 제한 시간은 Broker 호출마다 적용되고, 공개 API 한 요청은 Broker를 최대 2회(프로젝트 확인, 집계 조회 또는 보내기 전 확인) 부른다. CEO-011·024의 보내기 전 확인은 사용자 행을 잠근 트랜잭션 안에서 부른다. 요청 전체의 시간 예산은 따로 두지 않는다. 잘못된 서비스 토큰 또는 서로 같은 토큰을 설정하면 Broker가 내부 호출을 거부한다.

### CEO-014 · GET /api/v1/offerings/{id}/allocation-results

- 서비스/담당: Issuer / Issuer · P1 · v1
- 목적: 모집 성립 여부와 최종 배정·유효 납입 집계를 확인합니다.
- 요청: —
- 응답: status, allocatedTotal, validPaidQuantity, failureReason?
- 성공 HTTP: 200
- 처리/요구사항 근거: 모집 성립·배정 집계 · CEO-022
- 오류: 400 COMMON-001(id 형식), 401 AUTH-003·004·005(AUTH-004는 토큰의 사용자가 없을 때 포함), 403 AUTH-002(비활성 계정), 404 COMMON-004(없는 대상·다른 기업의 사업, 같은 본문), 500 COMMON-999(Broker 설정·응답 계약 오류), 503 COMMON-009(Broker 일시 장애). 확인 순서와 Broker 응답 분류는 위 "Broker 내부 HTTP 인증"을 따른다.

### CEO-015 · GET /api/v1/securities/{id}/issuance-results

- 서비스/담당: Issuer / Issuer · P1 · v1
- 목적: 온체인 발행과 고객계좌부 대사 완료 여부를 확인합니다.
- 요청: —
- 응답: issuanceStatus, issuedQuantity, reconciledAt?
- 성공 HTTP: 200
- 처리/요구사항 근거: 발행·권리 등록 · CEO-024
- 오류: 400 COMMON-001(id 형식), 401 AUTH-003·004·005(AUTH-004는 토큰의 사용자가 없을 때 포함), 403 AUTH-002(비활성 계정), 404 COMMON-004(없는 대상·다른 기업의 사업, 같은 본문), 500 COMMON-999(Broker 설정·응답 계약 오류), 503 COMMON-009(Broker 일시 장애). 확인 순서와 Broker 응답 분류는 위 "Broker 내부 HTTP 인증"을 따른다.

### CEO-016 · GET /api/v1/securities/{id}/funding-settlements

- 서비스/담당: Issuer / Issuer · P1 · v1
- 목적: 기업에 지급될 조달금과 수수료·지급 상태를 확인합니다.
- 요청: —
- 응답: raisedAmount, feeAmount, payableAmount, paidAmount, status
- 성공 HTTP: 200
- 처리/요구사항 근거: 모의 조달금 지급 · CEO-025
- 오류: 400 COMMON-001(id 형식), 401 AUTH-003·004·005(AUTH-004는 토큰의 사용자가 없을 때 포함), 403 AUTH-002(비활성 계정), 404 COMMON-004(없는 대상·다른 기업의 사업, 같은 본문), 500 COMMON-999(Broker 설정·응답 계약 오류), 503 COMMON-009(Broker 일시 장애). 확인 순서와 Broker 응답 분류는 위 "Broker 내부 HTTP 인증"을 따른다.

### CEO-017 · GET /api/v1/securities/{id}/overview

- 서비스/담당: Issuer / Issuer · P1 · v1
- 목적: 발행한 종목의 유통 중인 좌수와 생애주기 상태를 한눈에 확인합니다.
- 요청: asOf?
- 응답: securityId, lifecycleStatus, outstandingQuantity, holderCount, confirmedAt
- 성공 HTTP: 200
- 처리/요구사항 근거: 발행증권·권리자 집계, 실명·계좌 제외 · CEO-027·028·031
- 오류: 400 COMMON-001(id 형식·asOf 형식), 401 AUTH-003·004·005(AUTH-004는 토큰의 사용자가 없을 때 포함), 403 AUTH-002(비활성 계정), 404 COMMON-004(없는 대상·다른 기업의 사업, 같은 본문), 500 COMMON-999(Broker 설정·응답 계약 오류), 503 COMMON-009(Broker 일시 장애). 확인 순서와 Broker 응답 분류는 위 "Broker 내부 HTTP 인증"을 따른다.

### CEO-018 · GET /api/v1/securities/{id}/rights-summary

- 서비스/담당: Issuer / Issuer · P1 · v1
- 목적: 종목의 확정 권리자 수와 권리 보유량을 집계로 확인합니다.
- 요청: asOf?
- 응답: securityId, lifecycleStatus, outstandingQuantity, holderCount, confirmedAt
- 성공 HTTP: 200
- 처리/요구사항 근거: 발행증권·권리자 집계, 실명·계좌 제외 · CEO-027·028·031
- 오류: 400 COMMON-001(id 형식·asOf 형식), 401 AUTH-003·004·005(AUTH-004는 토큰의 사용자가 없을 때 포함), 403 AUTH-002(비활성 계정), 404 COMMON-004(없는 대상·다른 기업의 사업, 같은 본문), 500 COMMON-999(Broker 설정·응답 계약 오류), 503 COMMON-009(Broker 일시 장애). 확인 순서와 Broker 응답 분류는 위 "Broker 내부 HTTP 인증"을 따른다.

### CEO-019 · GET /api/v1/securities/{id}/rights-events

- 서비스/담당: Issuer / Issuer · P1 · v1
- 목적: 발행·이전·소멸에 따른 권리 수량 변경 이력을 집계로 확인합니다.
- 요청: from?, to?, eventType?
- 응답: {items, page, size, totalCount}. 각 항목은 eventType, aggregateQuantity, recordedAt을 반환합니다.
- 성공 HTTP: 200
- 처리/요구사항 근거: 권리변동 이력·체결과 이전 확정 구분 · CEO-029·030
- 오류: 400 COMMON-001(id 형식·from·to·eventType·page·size 형식, from ≥ to, size 1~100 밖), 401 AUTH-003·004·005(AUTH-004는 토큰의 사용자가 없을 때 포함), 403 AUTH-002(비활성 계정), 404 COMMON-004(없는 대상·다른 기업의 사업, 같은 본문), 500 COMMON-999(Broker 설정·응답 계약 오류), 503 COMMON-009(Broker 일시 장애). 확인 순서와 Broker 응답 분류는 위 "Broker 내부 HTTP 인증"을 따른다.

### CEO-020 · GET /api/v1/securities/{id}/trading-summary

- 서비스/담당: Issuer / Issuer · P1 · v1
- 목적: 매매 체결 수량과 실제 권리 이전이 확정된 수량을 비교합니다.
- 요청: from?, to?, eventType?
- 응답: tradeCount, tradedQuantity, confirmedQuantity
- 성공 HTTP: 200
- 처리/요구사항 근거: 권리변동 이력·체결과 이전 확정 구분 · CEO-029·030
- 오류: 400 COMMON-001(id 형식·from·to·eventType 형식, from ≥ to), 401 AUTH-003·004·005(AUTH-004는 토큰의 사용자가 없을 때 포함), 403 AUTH-002(비활성 계정), 404 COMMON-004(없는 대상·다른 기업의 사업, 같은 본문), 500 COMMON-999(Broker 설정·응답 계약 오류), 503 COMMON-009(Broker 일시 장애). 확인 순서와 Broker 응답 분류는 위 "Broker 내부 HTTP 인증"을 따른다.

### CEO-021 · POST /api/v1/projects/{id}/performance-reports

- 서비스/담당: Issuer / Issuer · P2 · v1
- 목적: 사업 실적과 관련 증빙을 증권사에 제출합니다.
- 요청: 경로 id(UUID), periodStart·periodEnd(YYYY-MM-DD, periodEnd ≥ periodStart), documentIds(CEO-006과 같은 규칙), summary(1~2000자, 공백만 불가). Idempotency-Key 헤더 필수(1~255자). 증빙은 CEO-003으로 먼저 올린다.
- 응답: reportId(UUID 문자열, Issuer가 만든 보고서 ID), reviewStatus(항상 SUBMITTED), reason(항상 null)
- 성공 HTTP: 202
- 처리/요구사항 근거: 실적 제출·검토 결과 · CEO-032·033. 종목 발행이 끝난 사업(projects.security_id가 있음)만 받는다. Broker를 부르지 않는다. 처리 순서: 사용자 행 잠금·상태 → 사업 있음·멤버 → 멱등 처리 → (새 요청만) 사업 행 잠금·security_id 확인 → 증빙 확인 → performance_reports·report_documents 저장 → `PERFORMANCE_REPORT_SUBMITTED` 편지 저장(한 트랜잭션). 검토 결과는 CEO-022로 본다.
- 오류: 400 COMMON-001(형식, 멱등 키), 401 AUTH-003·004·005(AUTH-004는 토큰의 사용자가 없을 때 포함), 403 AUTH-002(비활성 계정), 404 COMMON-004(없는 사업·멤버가 아닌 기업의 사업), 409 COMMON-006, 415 COMMON-002, 422 COMMON-007(종목이 없는 사업, 이 사업의 증빙이 아닌 ID). 거절된 요청은 멱등 기록·편지를 남기지 않는다.

### CEO-022 · GET /api/v1/projects/{id}/performance-reports

- 서비스/담당: Issuer / Issuer · P2 · v1
- 목적: 제출한 실적 보고서의 검토 상태와 결과를 확인합니다.
- 요청: 쿼리 page?(0 이상, 기본 0), size?(1~100, 기본 20). 입력 규칙과 page × size 제한은 CEO-004와 같다.
- 응답: { items[{reportId, reviewStatus, reason?}], page, size, totalCount }. reviewStatus는 SUBMITTED·UNDER_REVIEW·APPROVED·REJECTED.
- 성공 HTTP: 200
- 처리/요구사항 근거: 실적 제출·검토 결과 · CEO-032·033. 확인 순서는 CEO-007과 같고 Broker `GET /api/v1/internal/issuer/projects/{id}/performance-reports`를 부른다. reportId는 Issuer가 만든 ID를 Broker가 그대로 저장한 값이다. 정렬은 submitted_at 내림차순, 같으면 id 오름차순. Broker가 아직 편지를 받지 않은 보고서는 보이지 않는다.
- 오류: 400 COMMON-001(id·page·size 형식), 401 AUTH-003·004·005(AUTH-004는 토큰의 사용자가 없을 때 포함), 403 AUTH-002(비활성 계정), 404 COMMON-004(없는 사업·다른 기업의 사업, 같은 본문), 500 COMMON-999(Broker 설정·응답 계약 오류), 503 COMMON-009(Broker 일시 장애). Broker 응답 분류는 위 "Broker 내부 HTTP 인증"을 따른다.

### CEO-023 · GET /api/v1/securities/{id}/distributions

- 서비스/담당: Issuer / Issuer · P2 · v1
- 목적: 회차별 분배 기준일과 지급 예정·완료 금액을 확인합니다.
- 요청: 쿼리 page?(0 이상, 기본 0), size?(1~100, 기본 20). 입력 규칙과 page × size 제한은 CEO-004와 같다(쿼리에서만 읽고 같은 이름 헤더와 !·_ 접두사 파라미터는 무시, 빈 값은 기본값, 부호 없는 10진수만, 공백이 섞이거나 같은 이름이 두 번 이상 오면 400)
- 응답: { items[{roundId, status, recordAt, totalPayableAmount, paidAmount, version, payoutRequestId?}], page, size, totalCount }. version은 회차 버전(정수)이고 CEO-024의 expectedVersion에 그대로 넣는다. totalPayableAmount는 회차 지급 행(distribution_lines.payable_amount) 합계, paidAmount는 PAID 지급(distribution_payments) 금액 합계, 둘 다 원화 정수 문자열이고 계산 전 회차는 "0"·"0". payoutRequestId는 지급 요청이 없으면 null
- 성공 HTTP: 200
- 처리/요구사항 근거: 분배 예정·요청·결과 · CEO-034~036. Broker 종목 프로젝트 확인 → 멤버 → Broker `GET /api/v1/internal/issuer/securities/{id}/distributions`. 정렬은 record_at 내림차순, 같으면 id 오름차순.
- 오류: 400 COMMON-001(id가 표준 UUID 형식이 아님·page·size 형식), 401 AUTH-003·004·005(AUTH-004는 토큰의 사용자가 없을 때 포함), 403 AUTH-002(비활성 계정), 404 COMMON-004(없는 대상·다른 기업의 사업, 같은 본문), 500 COMMON-999(Broker 설정·응답 계약 오류), 503 COMMON-009(Broker 일시 장애). 확인 순서와 Broker 응답 분류는 위 "Broker 내부 HTTP 인증"을 따른다.

### CEO-024 · POST /api/v1/distributions/{id}/payout-requests

- 서비스/담당: Issuer / Issuer · P2 · v1
- 목적: 확정된 분배 회차에 대해 모의 지급 처리를 요청합니다.
- 요청: 경로 id(분배 회차 UUID), expectedVersion(0 이상 정수, JSON 정수 토큰만). Idempotency-Key 헤더 필수(1~255자).
- 응답: payoutRequestId(UUID 문자열, Issuer가 만든 지급 요청 ID), roundId, status(REQUESTED). 202는 "접수됨"이다.
- 성공 HTTP: 202
- 처리/요구사항 근거: 분배 예정·요청·결과 · CEO-034~036. 처리 순서: 사용자 존재·ACTIVE → Broker `GET /api/v1/internal/issuer/distributions/{id}/project`로 회차의 사업 확인 → (트랜잭션) 사용자 행 잠금·상태 → 사업 있음·멤버 → 멱등 처리 → (새 요청만) `issuer.payout_requests`에 (회차, expectedVersion) 기록(UNIQUE. 이미 있으면 422) → Broker `GET /api/v1/internal/issuer/distributions/{id}`로 status가 CONFIRMED이고 version이 expectedVersion과 같은지 확인 → `PAYOUT_REQUESTED` 편지 저장. 기록·멱등·편지는 한 트랜잭션이다. 같은 회차·같은 버전의 새 요청은 다른 키·다른 멤버여도 422이고(동시에 오면 하나만 202), 같은 키 재요청은 처음 결과다. 회차 버전이 바뀌면 새 버전으로 다시 요청할 수 있다. expectedVersion은 CEO-023의 version을 쓴다. 지급 요청자는 사업의 발행 기업 ID다. 확인과 Broker 반영 사이에 회차가 바뀌는 드문 경합이면 Broker는 지급 요청 행을 만들지 않는다. 그래서 CEO-023의 payoutRequestId가 끝내 생기지 않을 수 있고, 이때는 CEO-023으로 최신 상태를 본 뒤 CONFIRMED면 최신 version과 새 Idempotency-Key로 다시 요청한다. **한계**: 보내기 전 Broker 확인은 사용자 행을 잠근 트랜잭션 안에서 하므로, Broker가 느리면 최대 연결 + 읽기 제한 시간(기본 3초 + 5초) 동안 같은 사용자의 다른 상태 변경 POST가 기다린다. 트랜잭션 전 Broker 사업 확인이 멱등 재생보다 먼저라, Broker 장애 중에는 이미 끝난 요청을 같은 키로 다시 보내도 503이다.
- 오류: 400 COMMON-001(id·expectedVersion 형식, 멱등 키), 401 AUTH-003·004·005(AUTH-004는 토큰의 사용자가 없을 때 포함), 403 AUTH-002(비활성 계정), 404 COMMON-004(없는 회차·다른 기업 사업의 회차, 같은 본문), 409 COMMON-005(CONFIRMED가 아님·version 다름), 409 COMMON-006(같은 멱등 키에 다른 본문), 415 COMMON-002, 422 COMMON-007(같은 회차·같은 버전에 이미 지급 요청함), 500 COMMON-999(Broker 설정·응답 계약 오류), 503 COMMON-009(Broker 일시 장애). Broker 응답 분류는 위 "Broker 내부 HTTP 인증"을 따른다. 거절·실패한 요청은 멱등 기록·편지를 남기지 않는다.

### CEO-025 · GET /api/v1/securities/{id}/closeout

- 서비스/담당: Issuer / Issuer · P1 · v1
- 목적: 사업 최종 정산과 토큰증권 전량 소각 결과를 확인합니다.
- 요청: —
- 응답: status, outstandingQuantity, extinguishedQuantity, reconciledAt?
- 성공 HTTP: 200
- 처리/요구사항 근거: 최종 정산·권리 소멸 집계 · CEO-037
- 오류: 400 COMMON-001(id 형식), 401 AUTH-003·004·005(AUTH-004는 토큰의 사용자가 없을 때 포함), 403 AUTH-002(비활성 계정), 404 COMMON-004(없는 대상·다른 기업의 사업, 같은 본문), 500 COMMON-999(Broker 설정·응답 계약 오류), 503 COMMON-009(Broker 일시 장애). 확인 순서와 Broker 응답 분류는 위 "Broker 내부 HTTP 인증"을 따른다.

### CEO-026 · POST /api/v1/issuer/auth/register

- 서비스/담당: Issuer / Issuer · P0 · v2 추가
- 목적: 회원가입
- 요청: loginId, password
- 응답: userId, loginId
- 성공 HTTP: 201
- 처리/요구사항 근거: 공개. 중복 아이디는 409 AUTH-006.
- 오류: 공통 + AUTH 해당 코드 (04 참조)

### CEO-027 · POST /api/v1/issuer/auth/login

- 서비스/담당: Issuer / Issuer · P0 · v2 추가
- 목적: 로그인
- 요청: loginId, password
- 요청 헤더: `X-Issuer-Auth: browser`(선택). 있으면 Refresh Token을 쿠키로 함께 발급한다(CEO-043과 같은 쿠키). 없으면 Access Token만 준다(API 클라이언트용). `browser`가 아닌 값은 403 COMMON-003
- 응답: accessToken, expiresAt. Refresh Token은 본문에 넣지 않는다
- 성공 HTTP: 200
- 처리/요구사항 근거: 공개. Issuer 액세스 토큰 발급. 응답에 `Cache-Control: no-store`.
- 오류: 공통 + AUTH 해당 코드 (04 참조)

### CEO-028 · POST /api/v1/issuer/auth/logout

- 서비스/담당: Issuer / Issuer · P0 · v2 추가
- 목적: 로그아웃
- 요청: —
- 응답: —
- 성공 HTTP: 204
- 요청 헤더: `Authorization: Bearer <accessToken>`, Refresh Token 쿠키가 있거나 `X-Issuer-Auth`를 보내면 `X-Issuer-Auth: browser` 필수(아니면 403 COMMON-003)
- 처리/요구사항 근거: 클라이언트가 액세스 토큰을 폐기한다. 쿠키의 Refresh Token이 요청자 것이고 ACTIVE면 REVOKED로 바꾸고 쿠키를 지운다(Max-Age=0). Access Token은 서버에 상태가 없어 만료 전까지 유효하다(ADR-89).
- 오류: 공통 + AUTH 해당 코드 (04 참조)

### CEO-043 · POST /api/v1/issuer/auth/refresh

- 서비스/담당: Issuer / Issuer · P0 · v2 추가
- 목적: Refresh Token 쿠키로 Access Token을 갱신합니다.
- 요청: 헤더 `X-Issuer-Auth: browser`(필수), 쿠키 `__Secure-issuer_refresh`. 본문 없음. Authorization 헤더는 보지 않는다
- 응답: accessToken, expiresAt. 새 Refresh Token은 `Set-Cookie`로만 준다(본문에 넣지 않는다)
- 성공 HTTP: 200
- 쿠키: `__Secure-issuer_refresh`, `HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/api/v1/issuer/auth`, Max-Age는 최초 로그인 기준 남은 시간(최대 8시간, 갱신해도 늘지 않음). 브라우저는 `/issuer/api` 아래로 부르므로 nginx(`proxy_cookie_path`)와 로컬 vite 프록시(`cookiePathRewrite`)가 경로를 `/issuer/api/v1/issuer/auth`로 바꾼다. Broker(#174)와 같은 기준이다
- 처리/요구사항 근거: 공개 경로(쿠키로 인증). CSRF는 `X-Issuer-Auth` 헤더 요구와 SameSite=Strict로 막는다. 토큰은 32바이트 난수(base64url 43자)이고 DB(`issuer.sessions`)에는 SHA-256 해시만 저장한다. 쓸 때마다 회전한다: 쓴 행은 ROTATED로 남기고 같은 만료 시각의 새 ACTIVE 행을 만든다. ROTATED 토큰이 다시 오면(재사용) 그 사용자의 ACTIVE 세션을 모두 REVOKED로 바꾸고 401이다. 사용자가 비활성이면 그 사용자의 ACTIVE 세션을 모두 폐기하고 403 AUTH-002다. 거절할 때 한 폐기는 롤백하지 않는다. 토큰 원문·해시는 로그에 남기지 않는다. 응답에 `Cache-Control: no-store`
- 오류: 401 AUTH-004(쿠키 없음·형식 오류·없는 토큰·만료·폐기·재사용), 403 COMMON-003(`X-Issuer-Auth` 없음·다른 값), 403 AUTH-002(비활성 계정). 오류 코드는 [04_ERROR_CODE](04_ERROR_CODE.md)의 "현재 구현" 표 기준이다.

### CEO-029 · GET /api/v1/issuer/auth/me

- 서비스/담당: Issuer / Issuer · P0 · v2 추가
- 목적: 현재 사용자 조회
- 요청: `Authorization: Bearer <accessToken>` (issuer JWT), 본문 없음
- 응답: `userId`(문자열), `role`, `status`
- 성공 HTTP: 200
- 처리/요구사항 근거: 토큰의 `sub`로 `issuer.users`를 다시 조회해 현재 값을 반환한다.
- 오류: 401 AUTH-003(토큰 없음)·AUTH-004(잘못된 토큰·aud 불일치·사용자 없음)·AUTH-005(만료), 403 AUTH-002(비활성)

### CEO-030 · POST /api/v1/companies

- 서비스/담당: Issuer / Issuer · P2 · v2 추가
- 목적: 기업 등록
- 요청: businessNumber(숫자 10자리, 하이픈 불가, 체크섬 검증 없음), name(공백이 아닌 1~100자), representativeName(대표자 이름)·managerName(담당자 이름)(각각 공백이 아닌 1~50자, NUL 문자 불가), managerPhone(담당자 연락처, 숫자와 하이픈 9~13자). 새 등록에서는 세 칸이 모두 필수다. 연락처·이름은 개인정보라 이벤트·로그·예외 메시지에 남기지 않는다. Idempotency-Key 헤더 필수(1~255자).
- 응답: companyId(UUID 문자열), status
- 성공 HTTP: 201
- 처리/요구사항 근거: 가입 후 기업 등록; PENDING; 등록자를 OWNER로 소속 생성. 등록 시각을 `registration_requested_at`에 저장한다(CEO-039 재신청 때도 새 시각으로 갱신). 사용자당 소속 기업 최대 3개(기업 상태와 무관). 같은 트랜잭션에 Broker 승인 요청 편지 `COMPANY_REGISTRATION_REQUESTED`를 저장한다(ADR-93). 거절된 요청은 멱등 기록·편지를 남기지 않는다.
- 오류: 400 COMMON-001(입력값·멱등 키), 401 AUTH-003·004·005, 403 AUTH-002(비활성 계정), 409 COMPANY-001(사업자등록번호 중복)·COMPANY-002(기업 수 상한)·COMMON-006(같은 멱등 키에 다른 본문)

### CEO-031 · POST /api/v1/companies/{companyId}/documents

- 서비스/담당: Issuer / Issuer · P2 · v2 추가
- 목적: 기업 증빙 등록
- 요청: 경로 companyId(UUID), multipart/form-data 파트 file(파일 1개), documentType(BUSINESS_REGISTRATION·CORPORATE_REGISTRY·FINANCIAL_STATEMENT·OTHER). Idempotency-Key 헤더 필수(1~255자).
- 입력 규칙: file·documentType은 multipart 파트에서만 읽고 각각 정확히 1개여야 한다(없거나 두 개 이상이면 400). 같은 이름의 쿼리 파라미터·HTTP 헤더는 무시하므로 documentType을 쿼리로만 보내면 파트가 없어 400이고, 파트와 쿼리에 모두 있으면 파트 값만 쓴다. documentType은 파일이 아닌 파트여야 하고, 대소문자를 구분하며 앞뒤 공백을 지우지 않는다.
- 파일 정책: 1~10,485,760바이트(10MiB). 형식은 파일 앞부분 시그니처로만 판별한다(PDF `%PDF-`, JPG `FF D8 FF`, PNG `89 50 4E 47 0D 0A 1A 0A`). 확장자·Content-Type·파일명은 보지 않는다. 원본 파일명은 저장하지도 로그에 남기지도 않는다. 파일 내용은 시그니처만 검사하고 구조(PDF·이미지가 올바른지)는 검증하지 않는다. checksum은 SHA-256 소문자 16진수(0x 없음)다. 요청 전체는 11MB까지다.
- 응답: documentId(UUID 문자열), documentType, version(정수), uploadedAt(ISO 8601 UTC)
- 성공 HTTP: 201
- 처리/요구사항 근거: 소속 확인; multipart. 기업 상태와 관계없이 멤버면 받는다. 처리 순서: ① 형식 검사와 checksum 계산 → ② 사전 확인(읽기 전용: 사용자 존재·상태, 소속) → ③ 저장소 업로드(트랜잭션·잠금 밖) → ④ 트랜잭션: 사용자 행 FOR UPDATE·상태 → 소속 → 멱등 처리 → (새 요청만) 기업 행 FOR NO KEY UPDATE → version = 같은 기업·같은 documentType의 최대값 + 1(처음은 0) → 저장 → ⑤ 정리: 업로드가 예외로 끝나면 그 키 삭제를 한 번 시도하고 원래 오류(503/500)를 그대로 응답한다. 저장 트랜잭션이 예외로 끝나거나 멱등 재생이라 올린 파일을 쓰지 않았으면, 새 읽기 트랜잭션으로 그 object_ref를 가리키는 문서 행이 있는지 확인해 없을 때만 삭제한다. 커밋 단계 예외는 실제로 커밋됐을 수 있어서다. 확인 조회가 실패하면 지우지 않는다. 삭제는 최선 노력이라 실패해도 응답은 바뀌지 않고 경고 로그에 키만 남긴다. 커밋 결과가 불명확하면 파일을 보존한다. ①·②에서 거절되면 업로드하지 않는다. 멱등 해시는 대상 ID·documentType·checksum·크기로 만들고 경로는 템플릿으로 기록한다. object_ref는 company-documents/{uuid}.{pdf|jpg|png}다. 거절된 요청은 멱등 기록에 남기지 않는다.
- 오류: 400 COMMON-001(파일 없음·두 개·빈 파일·10MiB 초과·PDF/JPG/PNG가 아님, documentType 파트 없음·두 개·파일 파트·허용 값 아님, multipart 형식 오류(경계 누락 등), 멱등 키 없음·빈 값·255자 초과, companyId 형식), 401 AUTH-003·004·005, 403 AUTH-002(비활성 계정), 404 COMMON-004(멤버가 아닌 기업·없는 기업, 본문은 같고 instance만 다름), 409 COMMON-006(같은 멱등 키에 다른 대상·documentType·파일), 415 COMMON-002(multipart가 아닌 요청), 500 COMMON-999(저장소 설정 오류 등), 503 COMMON-009(저장소 일시 장애. 같은 키로 다시 보내면 된다). 오류 코드는 [04_ERROR_CODE](04_ERROR_CODE.md)의 "현재 구현" 표 기준이다.

### CEO-032 · POST /api/v1/projects/{id}/review-supplements

- 서비스/담당: Issuer / Issuer · P2 · v2 추가
- 목적: 보완 자료 제출
- 요청: 경로 id(UUID), reviewId(UUID), documentIds(CEO-006과 같은 규칙). Idempotency-Key 헤더 필수(1~255자).
- 응답: reviewId(UUID 문자열), status(SUBMITTED)
- 성공 HTTP: 202
- 처리/요구사항 근거: 보완 요청 상태에서만; Broker에 전달. 사업이 SUPPLEMENT_REQUIRED이고 reviewId가 current_review_id일 때만 받는다. 처리 순서와 증빙 확인은 CEO-006과 같고, status=SUBMITTED로 바꾸며 `PROJECT_REVIEW_SUPPLEMENTED` 편지를 같은 트랜잭션에 저장한다. 보완 증빙은 CEO-003으로 먼저 올린다.
- 오류: CEO-006과 같다. 422 COMMON-007은 사업이 SUPPLEMENT_REQUIRED가 아니거나 reviewId가 지금 심사가 아니거나 이 사업의 증빙이 아닌 ID다.

### CEO-039 · POST /api/v1/companies/{companyId}/registration-requests

- 서비스/담당: Issuer / Issuer · P2 · v2 추가(ADR-92)
- 목적: 반려된 기업의 승인 재신청
- 요청: 경로 companyId(UUID), 본문 없음. Idempotency-Key 헤더 필수(1~255자).
- 응답: companyId(UUID 문자열), status(PENDING), updatedAt(ISO 8601 UTC, 새 status_changed_at)
- 성공 HTTP: 202
- 처리/요구사항 근거: 사업자등록번호가 UNIQUE라 반려된 기업은 새로 등록하지 않고 같은 기업을 PENDING으로 되돌린다. 처리 순서: 사용자 행 잠금·상태 → 멤버 → 멱등 처리 → (새 요청만) 기업 행 잠금·REJECTED 확인 → status=PENDING, review_reason=NULL, status_changed_at=GREATEST(지금, 이전 값 + 1마이크로초), registration_requested_at=새 status_changed_at → `COMPANY_REGISTRATION_REQUESTED` 편지 저장(한 트랜잭션). 재신청 전 요청에 대한 Broker 결과가 늦게 와도 requestedAt이 달라 반영하지 않는다. 거절된 요청은 멱등 기록·편지를 남기지 않는다.
- 오류: 400 COMMON-001(companyId 형식, 멱등 키), 401 AUTH-003·004·005, 403 AUTH-002, 404 COMMON-004(멤버가 아닌 기업·없는 기업), 409 COMMON-006(같은 멱등 키를 다른 기업에 사용), 422 COMMON-007(기업이 REJECTED가 아님).

### CEO-040 · POST /api/v1/contracts/{id}/rejections

- 서비스/담당: Issuer / Issuer · P2 · v2 추가
- 목적: 확인한 버전의 투자계약을 발행인이 거절합니다.
- 요청: 경로 id(계약 UUID), version(0 이상 정수, JSON 정수 토큰만. 문자열·소수 불가), reason?(1~500자, 공백만·NUL 문자 불가. 기업이 쓴 내용 그대로 Broker에 전달되므로 화면에서 개인정보 입력 금지를 안내한다). Idempotency-Key 헤더 필수(1~255자).
- 응답: contractId, version, status. 202는 "접수됨"이라 status는 확인한 그대로 PROPOSED다. 거절 반영 결과(계약 REJECTED, 발행 신청 CANCELLED)는 Broker가 반영한 뒤 CEO-010과 `ISSUANCE_APPLICATION_DECIDED`(CANCELLED) 편지로 보인다.
- 성공 HTTP: 202
- 처리/요구사항 근거: 모의 계약 거절. 처리 순서는 CEO-011과 같다: 사용자 존재·ACTIVE → Broker `GET /api/v1/internal/issuer/contracts/{id}/project`로 계약의 사업 확인 → (트랜잭션) 사용자 행 잠금·상태 → 사업 있음·멤버 → 멱등 처리 → (새 요청만) CEO-010과 같은 Broker 조회로 현재 계약 ID가 경로 ID와 같고 PROPOSED이며 version이 같은지 확인 → `CONTRACT_REJECTED` 편지 저장. 같은 키 재요청은 Broker 상태가 바뀌어도 처음 응답을 돌려준다. 동의(CEO-011)와 거절이 함께 가면 Broker가 먼저 반영한 쪽이 확정되고 늦은 쪽은 기록만 한다(아래 "Broker 담당자용 계약"). 신청이 CANCELLED로 반영되면 CEO-009로 새 applicationId 신청이 열린다. **한계**: CEO-011과 같다.
- 오류: 400 COMMON-001(id·version·reason 형식, 멱등 키), 401 AUTH-003·004·005(AUTH-004는 토큰의 사용자가 없을 때 포함), 403 AUTH-002(비활성 계정), 404 COMMON-004(없는 계약·다른 기업 사업의 계약, 같은 본문), 409 COMMON-005(현재 계약이 아님·PROPOSED가 아님·version 다름), 409 COMMON-006(같은 멱등 키에 다른 본문), 415 COMMON-002, 500 COMMON-999(Broker 설정·응답 계약 오류), 503 COMMON-009(Broker 일시 장애). 거절·실패한 요청은 멱등 기록·편지를 남기지 않는다.

## Broker (67개)

활성 Broker 직원(STAFF)은 전체 종목을 관리한다. 종목 관리 범위에 기업·기관별 제한을 두지 않는다. 지갑 매핑(SEC-049)처럼 개별 API에 추가 권한 조건이 있으면 해당 조건을 적용한다.
발행(SEC-019~021·054)과 종료(SEC-034~036·055) API는 요청 시점의 직원 활성 상태를 확인한다. 변경 요청은 직원 행 잠금과 활성 상태 확인을 멱등 처리보다 먼저 수행하므로, 이미 접수된 요청을 같은 키로 재시도해도 비활성 직원은 403 COMMON-003으로 거절한다.

| ID | Method | 경로 | 기능 | 개발 담당 | 우선순위 |
|---|---|---|---|---|---|
| SEC-001 | GET | /api/v1/companies | 관리 범위 내 기업과 등록 승인 상태를 조회합니다. | Broker | P2 |
| SEC-002 | POST | /api/v1/companies/{id}/registration-decisions | 기업 등록을 승인하거나 반려하고 판단 사유를 기록합니다. | Broker | P2 |
| SEC-003 | GET | /api/v1/project-reviews | 증권사에 접수된 사업 심사 작업을 목록으로 확인합니다. | Broker | P2 |
| SEC-004 | GET | /api/v1/project-reviews/{id} | 개별 심사의 증빙과 처리 상태를 상세 조회합니다. | Broker | P2 |
| SEC-068 | POST | /api/v1/project-reviews/{id}/risk-diagnosis | 제출 자료로 사업의 AI 예비 위험도를 진단합니다. | Broker | P2 |
| SEC-005 | POST | /api/v1/project-reviews/{id}/decisions | 사업 심사 결과를 확정하고 사유를 남깁니다. | Broker | P2 |
| SEC-006 | POST | /api/v1/project-reviews/{id}/supplement-requests | 누락된 증빙이나 정정할 항목을 발행인에게 | Broker | P2 |
| SEC-007 | POST | /api/v1/project-reviews/{id}/valuations | 모의 외부 심사·가치평가 결과 기록 (이번 시연·개발 범위 제외) | Broker | P2 |
| SEC-008 | GET | /api/v1/issuance-applications | 승인된 사업이 제출한 발행 신청을 확인합니다. | Broker | P2 |
| SEC-009 | POST | /api/v1/issuance-applications/{id}/decisions | 증권 발행 신청의 승인·반려 여부를 확정합니다. | Broker | P2 |
| SEC-010 | POST | /api/v1/issuance-applications/{id}/contracts | 발행인에게 제시할 투자계약의 조건과 버전을 등록합니다. | Broker | P2 |
| SEC-011 | POST | /api/v1/offerings | 발행 수량·가격·청약 한도·일정을 포함한 공모 조건을 확정합니다. | Broker | P1 |
| SEC-012 | POST | /api/v1/offerings/{id}/filing-results | 모의 증권 신고 결과와 효력 발생 시각을 기록합니다. | Broker | P2 |
| SEC-013 | POST | /api/v1/offerings/{id}/publications | 공모 개시 요건을 확인해 투자자에게 상품을 공개합니다. | Broker | P1 |
| SEC-014 | GET | /api/v1/offerings/{id}/subscriptions | 공모에 접수된 청약과 유효 여부를 확인합니다. | Broker | P1 |
| SEC-015 | POST | /api/v1/offerings/{id}/allocation-runs | 청약 마감 후 모집 성립을 판정하고 배정을 확정합니다. | Broker | P1 |
| SEC-016 | POST | /api/v1/offerings/{id}/payment-reconciliations | 증거금을 납입에 충당하고 잔액 환불과 최종 유효 납입량을 확정합니다. | Broker | P1 |
| SEC-017 | POST | /api/v1/offerings/{id}/electronic-registrations | 확정 납입 명세를 사용해 모의 전자등록을 | Broker | P1 |
| SEC-018 | POST | /api/v1/electronic-registrations/{id}/decisions | 모의 전자등록의 승인 여부와 승인 좌수를 기록합니다. | Broker | P1 |
| SEC-019 | POST | /api/v1/securities/{id}/issuances | 전자등록 승인과 배정 명세를 대조해 최초 발행 작업을 만듭니다. | Broker + 팀원 2 | P1 |
| SEC-020 | GET | /api/v1/issuances/{id} | Owner 승인, 온체인 발행, 고객계좌부 대사 진행 상태를 조회합니다. | Broker + 팀원 2 | P1 |

| ID | Method | 경로 | 기능 | 개발 담당 | 우선순위 |
|---|---|---|---|---|---|
| SEC-021 | POST | /api/v1/issuances/{id}/owner-approvals | Owner가 제출한 발행 명세 승인 거래 해시를 등록합니다. | Broker + 팀원 2 | P1 |
| SEC-022 | POST | /api/v1/securities/{id}/funding-payouts | 발행과 대사가 끝난 뒤 발행인에게 모의 조달금 지급을 | Broker | P1 |
| SEC-023 | POST | /api/v1/securities/{id}/trading-activations | 모의 거래 지원을 확인하고 종목의 주문 접수를 개시합니다. | Broker + 팀원 1 | P1 |
| SEC-024 | GET | /api/v1/orders | 관리 범위의 매수·매도 주문을 상태별로 조회합니다. | Broker | P1 |
| SEC-025 | GET | /api/v1/orders/{id} | 개별 주문의 체결량, 예약량, 현재 상태를 확인합니다. | Broker | P1 |
| SEC-026 | POST | /api/v1/executions | 모의 거래소 체결을 접수해 주문 검증과 결제를 시작합니다. | Broker + 팀원 3 | P1 |
| SEC-027 | GET | /api/v1/executions/{tradeId} | 개별 체결의 온체인 이전·원화 결제·계좌부 반영 상태를 확인합니다. | Broker + 팀원 3 | P1 |
| SEC-028 | GET | /api/v1/securities/{id}/positions | 종목별 계좌의 확정 보유 좌수와 예약 좌수를 조회합니다. | Broker + 팀원 3 | P1 |
| SEC-029 | GET | /api/v1/securities/{id}/rights-events | 종목의 발행·이전·소멸에 따른 계좌별 권리 변경 이력을 조회합니다. | Broker + 팀원 3 | P1 |
| SEC-030 | POST | /api/v1/performance-reports/{id}/decisions | 발행인이 제출한 실적을 검토하고 결과를 확정합니다. | Broker | P2 |
| SEC-031 | POST | /api/v1/securities/{id}/distribution-rounds | 기준 시각의 확정 잔고를 고정해 회차별 분배금을 계산합니다. | Broker | P1 |
| SEC-032 | POST | /api/v1/distributions/{id}/payments | 승인된 지급 | Broker | P2 |
| SEC-033 | GET | /api/v1/distributions/{id}/payments | 회차별 지급 결과와 지급 대기·실패 건을 조회합니다. | Broker | P2 |
| SEC-034 | POST | /api/v1/securities/{id}/closeouts | 신규 주문을 제한하고 미결 건을 정리해 종료 작업을 시작합니다. | Broker + 팀원 2 | P1 |
| SEC-035 | GET | /api/v1/closeouts/{id} | 이전 정지, 소각 명세, 미결 사유와 종료 진행을 확인합니다. | Broker + 팀원 2 | P1 |
| SEC-036 | POST | /api/v1/closeouts/{id}/owner-approvals | Owner가 제출한 최종 소각 명세 승인 거래 해시를 등록합니다. | Broker + 팀원 2 | P1 |
| SEC-037 | GET | /api/v1/reconciliation-cases | 원장 실패, 장부 불일치와 복구 대기 사례를 조회합니다. | Broker + 팀원 3 | P1 |
| SEC-038 | POST | /api/v1/reconciliation-cases/{id}/retries | 장부 불일치나 미확정 처리에 대해 수동 재처리를 | Broker + 팀원 3 | P1 |
| SEC-039 | POST | /api/v1/broker/auth/login | 로그인 | Broker | P0 |
| SEC-040 | POST | /api/v1/broker/auth/logout | 로그아웃 | Broker | P0 |
| SEC-041 | GET | /api/v1/broker/auth/me | 현재 사용자 조회 | Broker | P0 |

| ID | Method | 경로 | 기능 | 개발 담당 | 우선순위 |
|---|---|---|---|---|---|
| SEC-042 | POST | /api/v1/securities | 업무 종목 생성 | Broker + 팀원 1 | P1 |
| SEC-043 | POST | /api/v1/securities/{id}/chain-registrations | Owner 배포 결과 등록 | Broker + 팀원 1 | P1 |
| SEC-044 | POST | /api/v1/securities/{id}/identity-registrations | 투자자 신원 등록 | Broker + 팀원 1 | P1 |
| SEC-045 | POST | /api/v1/securities/{id}/transfer-restrictions | 동결 또는 해제 | Broker + 팀원 1 | P1 |
| SEC-046 | POST | /api/v1/securities/{id}/trading-suspensions | 거래 정지 | Broker + 팀원 1 | P1 |
| SEC-047 | POST | /api/v1/securities/{id}/trading-resumptions | 거래 재개 | Broker + 팀원 1 | P1 |
| SEC-048 | POST | /api/v1/investors/{id}/verifications | 모의 투자자 검증 | Broker + 팀원 1 | P1 |
| SEC-049 | POST | /api/v1/accounts/{id}/wallet-bindings | 데모 주소 매핑 | Broker + 팀원 1 | P1 |
| SEC-050 | GET | /api/v1/securities | 종목 목록 | Broker + 팀원 1 | P1 |
| SEC-051 | GET | /api/v1/securities/{id} | 종목 상세 | Broker + 팀원 1 | P1 |
| SEC-052 | GET | /api/v1/securities/{id}/chain-registration | 컨트랙트 등록 조회 | Broker + 팀원 1 | P1 |
| SEC-053 | GET | /api/v1/securities/{id}/identity-registrations | 투자자 등록 목록 | Broker + 팀원 1 | P1 |
| SEC-054 | GET | /api/v1/issuances/{id}/manifest | 발행 승인 명세 조회 | Broker + 팀원 2 | P1 |
| SEC-055 | GET | /api/v1/closeouts/{id}/manifest | 소각 승인 명세 조회 | Broker + 팀원 2 | P1 |
| SEC-056 | GET | /api/v1/offerings/{id}/allocation-runs | 배정 결과 | Broker | P1 |
| SEC-057 | GET | /api/v1/offerings/{id}/payment-reconciliations | 납입 결과 | Broker | P1 |
| SEC-058 | GET | /api/v1/electronic-registrations/{id} | 전자등록 결과 | Broker | P1 |
| SEC-059 | GET | /api/v1/performance-reports | 실적 목록 | Broker | P2 |
| SEC-060 | GET | /api/v1/performance-reports/{id} | 실적 상세 | Broker | P2 |
| SEC-061 | GET | /api/v1/executions | 직원용 체결·결제·권리이전 목록 | Broker | P1 |
| SEC-062 | GET | /api/v1/reconciliation-cases/{id} | 직원용 원장 대사 처리 건 상세 | Broker | P1 |
| SEC-063 | GET | /api/v1/investor-onboarding/accounts | 직원용 투자자 증권계좌 목록 | Broker | P1 |
| SEC-064 | GET | /api/v1/investor-onboarding/accounts/{id} | 증권계좌와 검증·지갑·신원 상세 | Broker | P1 |
| SEC-065 | GET | /api/v1/chain-operations | 직원용 체인 작업 통합 목록 | Broker | P1 |
| SEC-066 | GET | /api/v1/chain-operations/{id} | 체인 작업 단계와 제출 시도 상세 | Broker | P1 |
| SEC-067 | GET | /api/v1/chain-transaction-attempts/{txHash} | 거래 해시로 제출 시도 조회 | Broker | P1 |

### SEC-001 · GET /api/v1/companies

- 서비스/담당: Broker / Broker · P2 · v1

- 목적: 관리 범위 내 기업과 등록 승인 상태를 조회합니다.
- 요청: status?(PENDING·APPROVED·REJECTED), page?(기본 0), size?(기본 20, 최대 100)
- 응답: items[{companyId, name, status, requestedAt?, decidedAt?}], page, size, totalCount. `name`은 Issuer 기업명이며 등록된 이름을 받을 수 없으면 null이다.
- 성공 HTTP: 200
- 처리: 활성 Broker STAFF가 Issuer의 등록 상태를 내부 HTTP로 조회한다. PENDING 기업은 `requestedAt`을, 결정이 반영된 기업은 `decidedAt`을 반환한다.
- 오류: 공통 + COMMON 해당 코드 (04 참조)

### SEC-001 보조 조회 · GET /api/v1/companies/{id}

- 활성 Broker 직원이 기업 ID로 Issuer의 기업명·사업자등록번호·등록 상태·최근 반영 시각·제출 서류 정보와 Broker에 저장된 결정 이력을 조회한다.
- HTTP 200: `companyId`, `name`, `status`, `updatedAt`, `businessNumber`, `documents[{documentId, documentType, version, uploadedAt}]`, `history[{decision, reason, requestedAt, decidedAt}]`. 서류는 제출 시각 내림차순이며 없으면 빈 배열이다. 이력은 결정 시각 내림차순이며 `reason`·`name`은 없으면 null이다. 이력에는 접수된 결정이 포함되고, 현재 등록 상태는 Issuer 반영 결과로 표시한다.
- 오류는 공통 인증·조회 계약을 따른다. 기업 증빙 원본과 담당자 연락처는 이 조회의 응답에 포함하지 않는다.

### SEC-002 · POST /api/v1/companies/{id}/registration-decisions

- 서비스/담당: Broker / Broker · P2 · v1
- 목적: 기업 등록을 승인하거나 반려하고 판단 사유를 기록합니다.
- 요청: decision(APPROVED·REJECTED), requestedAt(SEC-001의 등록 요청 시각), reason?(반려 시 필수, 최대 2000자), Idempotency-Key(필수)
- 응답: companyId, decision, decidedAt
- 성공 HTTP: 202(결정 접수). `Location` 헤더는 반환하지 않는다.
- 후속 조회: SEC-001 목록에서 응답의 `companyId`와 일치하는 기업의 등록 상태를 확인한다. Issuer가 결정을 반영하기 전에는 `PENDING`이 유지된다.
- 처리: Issuer에서 현재 PENDING 상태를 확인하고, 입력과 Issuer의 요청 시각이 모두 Broker Inbox로 받은 최신 등록 요청과 같은지 확인한다. Broker가 받은 `requestedAt`을 그대로 `COMPANY_REGISTRATION_DECIDED`에 담고 결정·멱등 기록·Outbox를 한 트랜잭션으로 저장한다. 한 등록 요청에 결정은 한 건이다. Issuer가 반영할 때까지 SEC-001과 CEO-001에는 기존 상태가 표시된다.
- 오류 상세: 없는 기업은 404, 아직 편지를 받지 않았거나 이미 결정했거나 요청 시각이 현재 요청과 다르면 422다. 내부 조회의 일시 장애는 503, 인증 설정·응답 계약 오류는 500이다.
- 오류: 공통 + COMMON 해당 코드 (04 참조)

### SEC-003 · GET /api/v1/project-reviews

- 서비스/담당: Broker / Broker · P2 · v1
- 목적: 증권사에 접수된 사업 심사 작업을 목록으로 확인합니다.
- 요청: status?, page?(기본 0), size?(기본 20, 최대 100), includeProject?(기본 false)
- 응답: items[{reviewId, projectId, documentRefs[], status, receivedAt}], page, size, totalCount. 미기록 접수 시각은 null이다.
- `includeProject=true`일 때 목록의 사업별 이름 정보 `projectNames`를 추가한다. 키는 사업 ID이고 값은 `{projectId, projectName, companyName}`이다.
- 성공 HTTP: 200
- 처리: 활성 Broker 직원이 접수된 심사를 조회한다. 접수 시각 내림차순, 같은 시각은 reviewId 오름차순이다. 조회는 심사 상태를 변경하지 않는다.
- 오류: 공통 + COMMON 해당 코드 (04 참조)

### SEC-004 · GET /api/v1/project-reviews/{id}

- 서비스/담당: Broker / Broker · P2 · v1
- 목적: 개별 심사의 증빙과 처리 상태를 상세 조회합니다.
- 요청: `includeProject?` (기본값 false). true이면 연결된 Issuer 사업의 정보를 함께 조회한다.

- 응답: reviewId, projectId, documentRefs[], status, receivedAt, history[{action, reason, at}], _links(조건부). history는 저장된 심사 처리 이력을 최신순으로 반환하며 reason과 receivedAt은 미기록이면 null이다. 결정 접수가 이력에 있어도 status는 Issuer 반영 전까지 기존 상태를 유지한다.
- 사업 정보 요청 시 `project{name, summary, fundingPurpose, businessCost}`를 포함한다. `businessCost`는 원 단위 문자열이다.
- 승인·반려 링크: 심사 상태가 RECEIVED이고 반영 대기 결정이나 보완 요청이 없을 때만 _links.decide에 method="POST"와 href="/api/v1/project-reviews/{reviewId}/decisions"를 반환한다. href의 reviewId는 조회한 심사 ID다. 승인·반려·보완 요청이 이미 접수됐거나 상태가 RECEIVED가 아니면 _links 필드를 생략한다. 실제 요청은 SEC-005에서 직원 권한과 심사 상태를 다시 확인한다.
- 성공 HTTP: 200
- 처리: 활성 Broker 직원이 심사 상세를 조회한다. 증빙 참조는 documentId, documentType(기존 기록에 없으면 null), version, objectRef, checksum을 반환한다. 조회는 심사 상태를 변경하지 않는다. 심사가 없으면 404다.
- 오류: 공통 + COMMON 해당 코드 (04 참조)

### SEC-068 · POST /api/v1/project-reviews/{id}/risk-diagnosis

- 요청: Broker JWT, 경로 `id`(심사 UUID). 요청 본문은 없다.
- 처리: 활성 직원을 확인한 뒤 해당 사업의 사업 요약, 자금 용도, 총사업비 문자열과 증빙 종류를 진단에 사용한다. 심사 상태와 처리 이력은 유지된다.
- 성공(200): `riskPercent`(0~100 정수 또는 자료 부족 시 null), `reasons`(평가 근거), `followUps`(추가 확인 항목). 점수는 사업 계획, 자금 계획, 증빙의 위험 점수를 같은 비중으로 평균한 뒤 내림한 값이다.
- 오류: 인증·권한 오류는 401·403, 심사 또는 사업이 없으면 404, 모델 호출 실패·시간 초과·잘못된 응답은 503.

### GET /api/v1/project-reviews/{id}/documents/{documentId}/file

- 활성 증권사 직원이 해당 심사 건에 첨부된 PDF를 조회한다.
- 성공 시 `application/pdf`로 파일을 반환한다. 심사 건이나 그 건에 속하는 PDF를 찾지 못하면 404를 반환한다.

### SEC-005 · POST /api/v1/project-reviews/{id}/decisions

- 서비스/담당: Broker / Broker · P2 · v1
- 목적: 사업 심사 결과를 확정하고 사유를 남깁니다.
- 요청: decision(APPROVED·REJECTED), reason?(반려 시 필수, 최대 2000자), Idempotency-Key(필수)
- 응답: reviewId, status(현재 심사 상태, 반영 전에는 RECEIVED), decidedAt
- 성공 HTTP: 202(결정 접수). `Location` 헤더는 반환하지 않는다.
- 후속 조회: 응답의 `reviewId`로 SEC-004 심사 상세를 조회한다. Issuer가 처리 결과를 반영하기 전에는 `RECEIVED`가 유지된다.
- 처리: 활성 Broker 직원이 `RECEIVED` 심사를 승인 또는 반려로 접수한다. 승인에 가치평가 기록이 필요하지 않다. 처리 이력·반영 대기 결정(`pending_status`)·심사별 순번·`PROJECT_REVIEW_STATUS_CHANGED` Outbox를 한 트랜잭션에 저장하고, 심사 상태는 바꾸지 않는다. Issuer가 편지를 받은 뒤에야 Broker 심사 상태가 APPROVED·REJECTED로 바뀐다(반영 전에는 SEC-003·004 조회도 RECEIVED). 반영 대기 결정이 있는 심사에 새 결정을 낼 수 없다(422). 같은 멱등 키·같은 본문은 기존 결과를 반환한다. 새 요청으로 이미 확정된 심사를 다시 처리할 수 없다. Issuer에서 사업 상태를 갱신하고, 심사 의견은 `CEO-007`에서 조회한다.
- 오류: 공통 + COMMON 해당 코드 (04 참조)

### SEC-006 · POST /api/v1/project-reviews/{id}/supplement-requests

- 서비스/담당: Broker / Broker · P2 · v1
- 목적: 누락되거나 정정이 필요한 증빙을 발행인에게 요청합니다.
- 요청: missingDocumentTypes[](한 개 이상, 중복 불가), reason(공백 불가, 최대 2000자), Idempotency-Key(필수)
- 응답: reviewId, status(현재 심사 상태, 반영 전에는 RECEIVED), decidedAt
- 성공 HTTP: 202(보완 요청 접수). `Location` 헤더는 반환하지 않는다.
- 후속 조회: 응답의 `reviewId`로 SEC-004 심사 상세를 조회한다. Issuer가 처리 결과를 반영하기 전에는 `RECEIVED`가 유지된다.
- 처리: 활성 Broker 직원이 `RECEIVED` 심사의 보완 요청을 접수한다. 보완 사유와 증빙 종류, 반영 대기 결정, 심사별 순번, `PROJECT_REVIEW_STATUS_CHANGED` 편지를 한 트랜잭션으로 저장하고 심사 상태는 바꾸지 않는다. Issuer가 편지를 받은 뒤에야 Broker 심사 상태가 `SUPPLEMENT_REQUIRED`로 바뀐다. 그 틈에 사장님이 보완을 내도 같은 심사로 다시 접수한다(반영 대기 보완 요청을 해제). 같은 멱등 키·본문은 기존 응답을 반환한다. 결과가 Issuer에 반영되면 사장님이 `CEO-032`로 보완 자료를 제출할 수 있다.
- 오류: 공통 + COMMON 해당 코드 (04 참조)

### SEC-007 · POST /api/v1/project-reviews/{id}/valuations

`#158`에 따라 가치평가는 이번 개발·시연 범위에서 제외한다. 사업 심사(SEC-005)에서 승인 조달금액을 별도 기록하는 기능도 이번 범위에서 제외한다. 목표 모집금액은 공모 조건 확정(SEC-011) 시 목표 좌수와 단가로 정한다. 아래 요청·응답은 후속 개발을 위한 설계안이다.

- 서비스/담당: Broker / Broker · P2 · v1
- 목적: 모의 외부 심사와 가치평가 결과를 기록합니다.
- 요청: outcome, estimatedValue, summary
- 응답: valuationId, status
- 성공 HTTP: 201

- 처리/요구사항 근거: 모의 외부 평가 · SEC-008
- 오류: 공통 + COMMON 해당 코드 (04 참조)

### SEC-008 · GET /api/v1/issuance-applications

- 목록 표시용 `requestedAt`, `offeringTitle`, `currentContract{contractId, status, acceptedAt}`를 각 항목에 포함한다. 연결된 공모나 계약이 없으면 해당 정보는 null이다. `includeProject=true` 요청은 SEC-003과 동일한 `projectNames`를 추가한다.

- 서비스/담당: Broker / Broker · P2 · v1
- 목적: 승인된 사업이 제출한 발행 신청을 확인합니다.
- 요청: status?, page?(기본 0), size?(기본 20, 최대 100)
- 응답: items[{applicationId, projectId, status, offeringId?}], page, size, totalCount. 승인된 신청에서 offeringId가 비어 있으면 조건 검토 중, 값이 있으면 조건 확정으로 표시한다.
- 성공 HTTP: 200
- 처리: 활성 Broker 직원이 Issuer 편지로 접수한 발행 신청을 조회한다.
- 오류: 공통 + COMMON 해당 코드 (04 참조)

### SEC-008 보조 조회 · GET /api/v1/issuance-applications/{id}

- 요청: 신청 UUID. 활성 Broker 직원만 조회할 수 있다.
- 선택 쿼리 `includeProject`(기본 false)를 true로 보내면 Broker가 신청의 `projectId`로 Issuer 내부 사업 조회를 호출한다. 응답에 `project{companyId, companyName, name, summary, fundingPurpose, businessCost}`를 추가한다. 기업명은 기존 Issuer 내부 기업 조회를 사용하며 등록 이름이 없으면 null이다. 총사업비는 원 단위 JSON 정수 문자열이다. 기본 조회는 Issuer를 호출하지 않는다.
- HTTP 200: `applicationId`, `projectId`, `reviewId`, `status`, `offeringId`, `desiredQuantity`, `desiredUnitPrice`, `requestedAt`, `decidedAt`, `decisionReason`, `desiredOpensAt`, `desiredClosesAt`, `desiredMinSuccessRateBps`, `applicationReason`.
- 좌수와 단가는 JSON 정수 문자열이다. 시각은 ISO 8601 UTC 문자열이다. 공모 연결·접수 시각·결정 정보가 기록되지 않았거나 기존 이벤트에 희망 조건이 없으면 해당 응답 필드는 `null`이다.
- 사업 심사 제출 서류는 `reviewId`로 SEC-004의 `documentRefs`를 조회한다. 희망 조건은 신청 내용으로 표시하고 실제 공모 조건은 SEC-011에서 확정한다.
- 오류: 경로 ID 형식 오류는 400, 인증 오류는 401, 비활성 직원은 403 COMMON-003, 없는 신청은 404 COMMON-004다.
- Issuer 내부 조회: `GET /api/v1/internal/broker/projects/{projectId}`에 Broker → Issuer 서비스 토큰을 보낸다. 응답은 `projectId, companyId, name, summary, fundingPurpose, businessCost`다. 잘못된 내부 응답이나 서비스 설정 오류는 500 COMMON-999, 접속·시간 초과 등 일시 장애는 503 COMMON-009다.

### SEC-009 · POST /api/v1/issuance-applications/{id}/decisions

- 서비스/담당: Broker / Broker · P2 · v1
- 목적: 증권 발행 신청의 승인·반려 여부를 확정합니다.
- 요청: decision(APPROVED·REJECTED), reason?(반려 시 필수, 최대 2000자), Idempotency-Key(필수)
- 응답: applicationId, projectId, status
- 성공 HTTP: 200
- 처리: 활성 Broker 직원이 미확정 신청을 승인·반려한다. 신청 상태, 결정 사유·시각·직원, `ISSUANCE_APPLICATION_DECIDED` Outbox를 한 트랜잭션으로 저장한다. Issuer 반영은 비동기다.
- 오류: 공통 + COMMON 해당 코드 (04 참조)

### SEC-010 · POST /api/v1/issuance-applications/{id}/contracts

- 서비스/담당: Broker / Broker · P2 · v1
- 목적: 발행인에게 제시할 투자계약의 조건과 버전을 등록합니다.
- 요청: termsVersion(0 이상 정수), contractDocumentId(UUID), terms?(본문 문자열, 최대 20000자), Idempotency-Key(필수)
- 응답: contractId, status, version
- 성공 HTTP: 201
- 처리: 활성 Broker 직원은 승인된 신청에 계약을 제시한다. `contractDocumentId`는 같은 신청에 등록한 PDF ID여야 하며, 일치하는 문서가 없으면 404 COMMON-004다. 새 버전은 현재 버전보다 커야 하고 직전 미동의 제안은 SUPERSEDED로 전환한다. 동의가 완료된 계약의 새 제안은 차단한다.
- 오류: 공통 + COMMON 해당 코드 (04 참조)

### SEC-010 보조 API · 계약 PDF 등록·버전 조회

| 경로 | 계약 |
| --- | --- |
| POST /api/v1/issuance-applications/{id}/contract-documents | 활성 직원 전용. multipart PDF `file` 1개, 최대 10 MiB, Idempotency-Key 필수. 201 `{contractDocumentId}`. 승인된 신청의 PDF를 보관하고 다른 신청의 제안에는 사용할 수 없다. 같은 요청을 재전송하면 원래 ID를 반환한다. PDF 등록만으로 기업에 제안되지는 않는다. |
| GET /api/v1/issuance-applications/{id}/contracts | 활성 직원 전용. `{items, _links}`. 버전 내림차순. 항목은 `{contractId,status,version,acceptedAt,pdfAvailable,terms}`. 선택 계약 본문 `terms`는 미기록이면 null이다. 발행 신청과 계약 상태에 따라 `_links.upload`, `_links.propose`, `_links.createOffering`을 제공한다. |
| GET /api/v1/issuance-applications/{id}/contracts/{contractId}/pdf | 활성 직원 전용. 해당 신청에 속한 계약 버전의 PDF를 제공한다. PDF가 연결된 과거 버전도 열람할 수 있다. |
| GET /api/v1/internal/issuer/projects/{projectId}/contracts/{contractId}/pdf | Issuer → Broker 서비스 인증 및 `X-Issuer-Project-Id` 필수. 정수 쿼리 `version` 필수. 사업 기준 현재 계약의 ID·버전이 일치하고 `PROPOSED` 또는 `ACCEPTED`일 때만 PDF를 제공한다. 불일치·이전 버전·파일 미연결은 404 COMMON-004다. |

파일 다운로드는 `application/pdf`와 `Cache-Control: no-store`를 사용한다. 기존에 저장된 계약 버전 중 PDF가 연결되지 않은 경우 직원 조회의 `pdfAvailable`은 false다.

### SEC-011 · POST /api/v1/offerings

- 서비스/담당: Broker / Broker · P1 · v1
- 목적: 발행 수량·가격·청약 한도·일정을 포함한 공모 조건을 확정합니다.
- 요청: applicationId, title, targetQuantity, unitPrice, subscriptionLimit, marginRateBps, opensAt, closesAt
- 응답: offeringId, status, version
- 성공 HTTP: 201
- 처리/요구사항 근거: 공모 조건 확정, 시연 100% 증거금 · SEC-011
- 시연 공모는 `targetQuantity="10000"`, `unitPrice="10000"`, `subscriptionLimit="3000"`으로 설정한다. 목표 모집금액은 목표 좌수 × 단가인 1억 원이다. 개인 청약한도 30%는 이 공모의 설정값이다. 청약 접수 시 저장된 한도를 기준으로 투자자별 유효 청약의 누적 합계를 검증한다.
- 승인된 신청에서 최신 투자계약이 ACCEPTED일 때만 공모를 생성한다. 확정 화면은 SEC-010 보조 조회의 `_links.createOffering`에 따라 버튼을 표시한다.
- 공모 생성과 `PROJECT_OFFERING_LINKED` Outbox 저장을 같은 트랜잭션에서 처리한다. 같은 멱등 요청은 처음 응답을 반환하며 통보를 추가하지 않는다.
- 오류: 공통 + TOKEN/IDENTITY 해당 코드 (04 참조)

### SEC-012 · POST /api/v1/offerings/{id}/filing-results

- 서비스/담당: Broker / Broker · P2 · v1
- 목적: 모의 증권 신고 결과와 효력 발생 시각을 기록합니다.
- 요청: multipart/form-data. 필수 `filing`(증권신고서), 필수 `disclosure`(투자설명서), 선택 `ipValuation`(IP 가치평가서)의 PDF 각 1개, 합계 최대 10 MiB. Idempotency-Key 필수.
- 응답: offeringId, status, version, submittedAt, effectiveAt, registeredAt, fileUrl(증권신고서). 제출 시각(`submittedAt`), 효력 발생 시각(`effectiveAt`), 등록 시각(`registeredAt`)은 모두 같은 서버 시각을 ISO 8601 UTC 문자열로 반환한다.
- 성공 HTTP: 200
- 처리/요구사항 근거: 신고·효력 확인 후 공개 · SEC-012·013
- 오류: 공통 + OFFER 해당 코드 (04 참조)

### SEC-013 · POST /api/v1/offerings/{id}/publications

- 서비스/담당: Broker / Broker · P1 · v1
- 목적: 공모 개시 요건을 확인해 투자자에게 상품을 공개합니다.
- 요청: expectedVersion
- 응답: offeringId, status, publicAt?
- 성공 HTTP: 200
- 처리/요구사항 근거: 신고·효력 확인 후 공개 · SEC-012·013
- 오류: 공통 + TOKEN/IDENTITY 해당 코드 (04 참조)

### 이슈 #160 공모 문서와 증권사 화면 조회

아래 경로는 활성 증권사 직원용이다. 목록은 page(기본 0), size(기본 20, 최대 100), 선택 status를 받는다. 응답은 {items, page, size, totalCount}다.

| 경로 | 동작 |
|---|---|
| GET /api/v1/offerings/filing-results | 신고 목록. 필터 PENDING 또는 SUBMITTED. |
| GET /api/v1/offerings/{id}/filing-results | offeringId, title, companyName, filingType, reference, submissionStatus, submittedAt, effectiveStatus, effectiveAt, fileUrl, attachments[{type, fileName, fileUrl}], history. |
| GET /api/v1/offerings/publications | 공개 목록. 필터 READY 또는 COMPLETE. 공개 이력이 있으면 이후 청약 단계와 무관하게 COMPLETE다. |
| GET /api/v1/offerings/{id}/publications | offeringId, title, companyName, productType, offeringAmount, targetQuantity, unitPrice, subscriptionLimit, marginRateBps, opensAt, closesAt, publicationStatus, publishedAt, status, version, riskSummary, disclosureVersion, disclosureFileUrl, history. 금액·좌수는 JSON 정수 문자열, 증거금률은 정수 bps다. 공개 목록의 각 항목에도 확정 좌수·단가·한도·증거금률을 포함한다. |
| GET /api/v1/offerings/{id}/filing-results/file | 기존 직원용 신고서 PDF 다운로드 경로. |
| GET /api/v1/offerings/{id}/filing-results/attachments/{type} | 활성 직원용 개별 PDF 다운로드. type은 FILING, DISCLOSURE, IP_VALUATION 중 하나다. |
| GET /api/v1/offerings/{id}/disclosures/file | 직원용 투자설명서 PDF 확인. |
| GET /api/v1/offerings/{id}/disclosure | MTS 투자자용 PDF 다운로드. 공개 전, 또는 신고 때 연결된 공개용 PDF가 없으면 404. |
| GET /api/v1/internal/mts/offerings/{id}/disclosure | Broker 내부 PDF 제공. MTS 서비스 토큰으로만 접근한다. |

SEC-012는 DRAFT 또는 기존 FILING_PENDING에서 FILING_APPROVED로 전환한다. PDF는 Broker 전용 객체 저장소에 유형별로 저장한다. 첨부 목록과 신고 결과를 함께 저장하고, 공모에는 투자설명서 참조만 연결한다. 기존 단일 PDF 신고는 첨부 서류 한 건으로 계속 조회되며 기존 다운로드 URL을 사용한다. 제출 후 설명서 교체 API는 제공하지 않는다. 원본 파일명은 보관하지 않는다. history는 {action, at} 배열이며 FILING_SUBMITTED, DISCLOSURE_REGISTERED 또는 DISCLOSURE_REPLACED, PUBLISHED를 저장된 시각으로 보여 준다. 기업명은 Issuer 내부 기업 조회에 추가된 name을 사용한다.

### SEC-014 · GET /api/v1/offerings/{id}/subscriptions

- 서비스/담당: Broker / Broker · P1 · v1
- 목적: 공모에 접수된 청약과 유효 여부를 확인합니다.
- 요청: status?
- 응답: subscriptionId, quantity, status
- 성공 HTTP: 200
- 처리/요구사항 근거: 마감·성립 판정·균등 배정 · SEC-014
- 오류: 공통 + TOKEN/IDENTITY 해당 코드 (04 참조)

#### Broker 공모·정산 구현 (#122)

- 청약 마감 후 확인된 유효 청약을 배정한다. 모집·납입 미달 시 공모를 취소하고 예약 증거금 전액을 해제한다. 미배정분 환불은 예약 해제이며, 현금 원장에는 실제 납입 차감만 기록한다.
- 전자등록은 확정 납입 결과만 접수하고 승인 좌수와 납입 좌수를 대조한다.
- 모의 조달금 지급은 발행 및 계좌부 대사 완료 후 기존 지급 기록에 원화 지급액을 저장한다. SEC-022는 지급 기록의 조회 경로(`GET /api/v1/securities/{id}/funding-payouts/{payoutId}`)를 Location으로 반환한다. 발행 수수료는 시연 계약 기준 2%다.
- SEC-031은 기준 시각 이전에 저장된 대사 일치 스냅샷과 장부 버전을 고정한다. 시연 투자자 배분율은 40%다. 응답의 `issuerAmount`는 원화 문자열이며, 분배 재원에서 투자자별 절사 후 지급 합계를 뺀 금액이다. 권리자 좌수가 0이면 `ON_HOLD`, 기업 귀속액은 null이다. 전체 투자자 분배액이 0원이면 지급 없이 완료한다.

### SEC-013 공모 처리 현황 보조 조회

- `GET /api/v1/offerings/publications`와 `GET /api/v1/offerings/{id}/publications`에 `includeSettlement=true`를 전달하면 청약·배정·납입·전자등록·발행·지급 현황을 `settlement`에 포함한다. 상세 조회는 종목 생성이 가능한 공모에 `settlement._links.createSecurity`를 반환한다.
- `settlement`의 `securityId`, `allocation`, `payment`, `registration`, `issuance`, `payout`은 연결 데이터가 입력되기 전에는 null이다. 집계 값과 금액·좌수는 10진 정수 문자열이다.
- 단건 조회는 실행 가능한 작업을 `settlement._links`에 반환한다. 목록은 조회 자료만 반환한다. Owner 승인 해시는 기존 승인 API에서 검증한다.
- 청약 시작·마감은 서버 시각과 공개된 청약 일정으로 판정한다. 직원용 수동 마감은 이 계약의 범위에서 제외한다.

### SEC-015 · POST /api/v1/offerings/{id}/allocation-runs

- 서비스/담당: Broker / Broker · P1 · v1
- 목적: 청약 마감 후 모집 성립을 판정하고 배정을 확정합니다.
- 요청: expectedVersion
- 응답: allocationRunId, validQuantity, allocatedTotal, status
- 성공 HTTP: 201
- 처리/요구사항 근거: 마감·성립 판정·균등 배정 · SEC-014
- 오류: 공통 + OFFER 해당 코드 (04 참조)

### SEC-016 · POST /api/v1/offerings/{id}/payment-reconciliations

- 서비스/담당: Broker / Broker · P1 · v1
- 목적: 증거금을 납입에 충당하고 잔액 환불과 최종 유효 납입량을 확정합니다.
- 요청: allocationRunId
- 응답: settlementId, validPaidQuantity, refundedAmount, status
- 성공 HTTP: 201
- 처리/요구사항 근거: 증거금 충당 및 환불. 최종 납입 미달은 취소 · SEC-016
- 오류: 공통 + OFFER 해당 코드 (04 참조)

### SEC-017 · POST /api/v1/offerings/{id}/electronic-registrations

- 서비스/담당: Broker / Broker · P1 · v1
- 목적: 확정 납입 명세를 사용해 모의 전자등록을
- 요청: 합니다. 요청 paymentSettlementId
- 응답: registrationId, status, approvedQuantity?
- 성공 HTTP: 201
- 처리/요구사항 근거: 모의 전자등록 승인 검증 · SEC-017
- 오류: 공통 + OFFER 해당 코드 (04 참조)

### SEC-018 · POST /api/v1/electronic-registrations/{id}/decisions

- 서비스/담당: Broker / Broker · P1 · v1
- 목적: 모의 전자등록의 승인 여부와 승인 좌수를 기록합니다.
- 요청: decision, externalReference, approvedQuantity
- 응답: registrationId, status, approvedQuantity?
- 성공 HTTP: 200
- 처리/요구사항 근거: 모의 전자등록 승인 검증 · SEC-017
- 오류: 공통 + COMMON 해당 코드 (04 참조)

### SEC-019 · POST /api/v1/securities/{id}/issuances

- 서비스/담당: Broker / Broker + 팀원 2 · P1 · v1
- 목적: 전자등록 승인과 배정 명세를 대조해 최초 발행 작업을 만듭니다.
- 요청: registrationId, allocationRunId
- 응답: issuanceId, approvedTotal, allocationHash?, phase, operationIds[], ledgerStatus
- 성공 HTTP: 202
- 처리/요구사항 근거: 팀원 2. 최초 발행 작업과 대사 · SEC-018
- 오류: 공통 + ISSUE/REDEEM 해당 코드 (04 참조)

### SEC-020 · GET /api/v1/issuances/{id}

- 서비스/담당: Broker / Broker + 팀원 2 · P1 · v1
- 목적: Owner 승인, 온체인 발행, 고객계좌부 대사 진행 상태를 조회합니다.
- 요청: —
- 응답: issuanceId, approvedTotal, allocationHash?, phase, operationIds[], ledgerStatus
- 성공 HTTP: 200
- 처리/요구사항 근거: 팀원 2. 최초 발행 작업과 대사 · SEC-018
- 오류: 공통 + ISSUE/REDEEM 해당 코드 (04 참조)

### SEC-021 · POST /api/v1/issuances/{id}/owner-approvals

- 서비스/담당: Broker / Broker + 팀원 2 · P1 · v1
- 목적: Owner가 제출한 발행 명세 승인 거래 해시를 등록합니다.
- 요청: txHash
- 응답: issuanceId, status, ownerApprovalTxHash
- 성공 HTTP: 202
- 처리/요구사항 근거: Owner 수동 제출 승인 검증 후 Operator 실행 · SEC-018
- 오류: 공통 + ISSUE/REDEEM 해당 코드 (04 참조)

### SEC-022 · POST /api/v1/securities/{id}/funding-payouts

- 서비스/담당: Broker / Broker · P1 · v1
- 목적: 발행과 대사가 끝난 뒤 발행인에게 모의 조달금 지급을
- 요청: 합니다. 요청 issuanceId
- 응답: fundingPayoutId, payableAmount, status
- 성공 HTTP: 202
- 처리/요구사항 근거: 발행·대사 확정 이후 모의 지급 · SEC-019
- 오류: 공통 + COMMON 해당 코드 (04 참조)

### SEC-023 · POST /api/v1/securities/{id}/trading-activations

- 서비스/담당: Broker / Broker + 팀원 1 · P1 · v1
- 목적: 모의 거래 지원을 확인하고 종목의 주문 접수를 개시합니다.
- 요청: supportReference, expectedVersion
- 응답: securityId, status, openedAt?
- 성공 HTTP: 200
- 처리/요구사항 근거: 발행 대사 완료 후 Broker 서버의 종목별 모의 승인 참조를 대조하고 거래를 개시 · SEC-021
- 오류: 공통 + TOKEN/IDENTITY 해당 코드 (04 참조)

### SEC-024 · GET /api/v1/orders

- 서비스/담당: Broker / Broker · P1 · v1
- 목적: 관리 범위의 매수·매도 주문을 상태별로 조회합니다.
- 요청: securityId?, status?, orderId?, side?, securityCode?, productName?, from?(포함), until?(미포함), page?, size?
- 응답: orderId, side, quantity, filledQuantity, reservedQuantity, status, securityId, securityCode, productName, accountId, limitPrice, remainingQuantity, canceledQuantity, createdAt
- 성공 HTTP: 200
- 처리/요구사항 근거: 주문 접수·거래소 응답 상태 · SEC-022
- 오류: 공통 + TRADE/BC 해당 코드 (04 참조)

### SEC-025 · GET /api/v1/orders/{id}

- 서비스/담당: Broker / Broker · P1 · v1
- 목적: 개별 주문의 체결량, 예약량, 현재 상태를 확인합니다.
- 요청: —
- 응답: orderId, side, quantity, filledQuantity, reservedQuantity, status, securityId, securityCode, productName, accountId, limitPrice, remainingQuantity, canceledQuantity, createdAt
- 성공 HTTP: 200
- 처리/요구사항 근거: 주문 접수·거래소 응답 상태 · SEC-022
- 오류: 공통 + TRADE/BC 해당 코드 (04 참조)

### SEC-026 · POST /api/v1/executions

- 서비스/담당: Broker / Broker + 팀원 3 · P1 · v1
- 목적: 증권사 직원이 웹에서 모의 체결을 입력하고 주문과 결제용 예약을 검증합니다.
- 요청: tradeId, securityId, buyOrderId, sellOrderId, quantity, price, executedAt
- 응답: tradeId, status, chainStatus, cashStatus, ledgerStatus, txHash?
- 성공 HTTP: 202
- 처리/요구사항 근거: 활성 Broker STAFF만 접수. 같은 tradeId와 본문은 기존 결과를 반환하고 다른 본문은 409를 반환합니다. 체결과 양쪽 예약을 함께 저장합니다.
- 후속 처리: 워커가 예약된 체결을 BC-007에 전달합니다. 확정 이벤트와 해당 블록의 온체인 잔고를 확인하고, 같은 장부 기준에서 설명되는 차이만 원화·양쪽 계좌·예약에 함께 반영합니다. 거래 종료 후 신규 체결 요청은 거래 상태 검증에서 거절하며 기존 체결 재요청은 같은 결과를 조회할 수 있습니다.
- 종료 경계: 종료 후 최초 접수는 `executedAt`이 종료 전이라도 `409 (TRADE-004)`를 반환합니다. 종료 전에 접수된 체결의 예약은 결제 또는 해당 체결의 정리까지 유지합니다. [이슈 2 종료 경계](06_TEAM_3_API.md#이슈-2-종료-경계)
- 오류: 공통 + TRADE/BC 해당 코드 (04 참조)

### SEC-027 · GET /api/v1/executions/{tradeId}

- 서비스/담당: Broker / Broker + 팀원 3 · P1 · v1
- 목적: 개별 체결의 온체인 이전·원화 결제·계좌부 반영 상태를 확인합니다.
- 요청: —
- 응답: tradeId, status, chainStatus, cashStatus, ledgerStatus, txHash?
- 성공 HTTP: 200
- 처리/요구사항 근거: 활성 Broker STAFF가 저장된 체결 상태를 조회합니다.
- 오류: 공통 + TRADE/BC 해당 코드 (04 참조)

### SEC-061 · GET /api/v1/executions

- 대상: 활성 Broker STAFF
- 요청: orderId?, tradeId?, securityCode?, productName?, from?(포함), until?(미포함), page?(기본 0), size?(기본 20, 최대 100)
- 응답: items, page, size, totalCount. 각 체결에는 종목·매수/매도 계좌 ID, 체결 좌수·단가·시각, 원화 결제·수수료, 체인 작업 ID·해시·확정 시각, 결제·이전·원장 상태가 포함됩니다.
- 저장된 원화·좌수는 JSON 문자열로 반환합니다. 결제 또는 체인 증빙이 아직 없으면 해당 값은 null입니다.
- 성공 HTTP: 200

### SEC-028 · GET /api/v1/securities/{id}/positions

- 서비스/담당: Broker / Broker + 팀원 3 · P1 · v1
- 목적: 종목별 계좌의 확정 보유 좌수와 예약 좌수를 조회합니다.
- 요청: accountId?, page?, size?
- 응답: accountId, confirmedQuantity, reservedQuantity
- 성공 HTTP: 200
- 처리/요구사항 근거: 종목·권리자·권리 변경 상세 · SEC-025
- 오류: 공통 + TRADE/BC 해당 코드 (04 참조)

### SEC-029 · GET /api/v1/securities/{id}/rights-events

- 서비스/담당: Broker / Broker + 팀원 3 · P1 · v1
- 목적: 종목의 발행·이전·소멸에 따른 계좌별 권리 변경 이력을 조회합니다.
- 요청: accountId?, eventType?(ISSUE, BUY, SELL, BURN), from?(포함), to?(미포함), page?, size?
- 응답: eventId, signedQuantityDelta, txHash, recordedAt
- 성공 HTTP: 200
- 처리/요구사항 근거: 종목·권리자·권리 변경 상세 · SEC-025
- 오류: 공통 + TRADE/BC 해당 코드 (04 참조)

### SEC-030 · POST /api/v1/performance-reports/{id}/decisions

- 서비스/담당: Broker / Broker · P2 · v1
- 목적: 발행인이 제출한 실적을 검토하고 결과를 확정합니다.
- 요청: decision(APPROVED·REJECTED), reason?(반려 시 공백 아닌 사유 필수, 최대 2000자). Idempotency-Key 필수.
- 응답: reportId, status
- 성공 HTTP: 202. `Location` 헤더는 반환하지 않는다.
- 후속 조회: 응답의 `reportId`로 SEC-060 실적 상세를 조회한다. 상세의 `reviewStatus`로 Broker에 기록된 결정 결과를 확인한다.
- 처리: 활성 직원이 SUBMITTED 또는 기존 UNDER_REVIEW 보고서를 잠그고 결정과 결정자·시각을 저장한다. 확정 건의 다른 결정은 422다. 같은 멱등 키·요청은 최초 결과를 반환한다. CEO-022는 Broker 내부 조회에서 결과를 읽는다. 승인 보고서는 SEC-031 산정에 사용할 수 있다.
- 오류: 공통 + COMMON 해당 코드 (04 참조)

### SEC-031 · POST /api/v1/securities/{id}/distribution-rounds

- 서비스/담당: Broker / Broker · P1 · v1
- 목적: 기준 시각의 확정 잔고를 고정해 회차별 분배금을 계산합니다.
- 요청: reportId, recordAt, timezone, distributableAmount
- 응답: roundId, snapshotId, status, issuerAmount. `issuerAmount`는 확정 분배 재원에서 투자자별 원 단위 절사 후 지급액 합계를 뺀 기업 귀속액이다. 원 단위 JSON 정수 문자열로 반환하며, 기준일 권리자 보유 좌수 합계가 0이면 `null`이다.
- 성공 HTTP: 201
- 처리/요구사항 근거: 실적 확정과 기준일 분배금 산정 · SEC-027. 기준 시각까지 저장된 대사 일치 스냅샷을 사용한다. 사용 가능한 스냅샷이 있더라도 대상 좌수 합계가 0이면 회차를 `ON_HOLD`로 기록하고 분배금을 산정하지 않는다.
- 오류: 기준 시각에 사용할 수 있는 대사 완료 스냅샷이 없으면 `409 COMMON-005`를 반환하고 회차를 생성하지 않는다. 그 밖의 오류는 공통 오류 코드를 따른다(04 참조).

### SEC-032 · POST /api/v1/distributions/{id}/payments

- 서비스/담당: Broker / Broker · P2 · v1
- 목적: 활성 증권사 직원이 접수된 요청을 사용해 투자자별 모의 지급을 기록하고 예수금에 입금한다.
- 요청: payoutRequestId(UUID), Idempotency-Key 필수.
- 응답: roundId, status, totalPaidAmount, lines[]
- 성공 HTTP: 202. `Location` 헤더는 반환하지 않는다.
- 후속 조회: 응답의 `roundId`로 SEC-033 지급 결과를 조회해 회차와 계좌별 지급 상태를 확인한다.
- 처리: 회차를 잠그고 CONFIRMED 상태와 발행 기업의 REQUESTED 요청을 확인한다. 지급 예정액이 양수인 행만 지급 기록을 만들고, 지급 건별로 현금 원장에 기록해 해당 모의 계좌의 확정 예수금을 늘린다. 지급 행·요청·회차·원장·잔고를 한 트랜잭션에서 반영한다. 기존 예약 금액은 유지한다.
- 기존 지급 보정: COMPLETED 회차에 같은 지급 요청 ID와 새 멱등 키를 보내면 현금 원장에 아직 기록되지 않은 PAID 건만 입금한다. 이미 모두 입금됐거나 지급 요청 ID가 다르면 409다. 이전 지급의 상태와 지급 기록은 유지한다. 이미 처리된 멱등 키와 같은 요청은 최초 결과를 반환한다.
- 오류: 공통 + COMMON 해당 코드 (04 참조)

### SEC-033 · GET /api/v1/distributions/{id}/payments

- 서비스/담당: Broker / Broker · P2 · v1
- 목적: 회차별 지급 결과와 지급 대기·실패 건을 조회합니다.
- 요청: status?(PENDING·PAID·ZERO_AMOUNT·FAILED, 계좌별 지급 상태 필터)
- 응답: roundId, status(회차 상태), totalPaidAmount(회차 전체 지급액), lines[{accountId, eligibleQuantity, payableAmount, paidAmount, status, paymentReference?}]. 금액·좌수는 정수 문자열이다.
- 성공 HTTP: 200
- 처리/요구사항 근거: 요청 확인 및 모의 지급, 0원 회차 포함 · SEC-028·029
- 오류: 공통 + COMMON 해당 코드 (04 참조)

### 이슈 #162 · 증권사 분배 회차 조회·확정

- `GET /api/v1/distributions`: 활성 증권사 직원용. status?(회차 상태), productName?·companyName?(대소문자 구분 없이 부분 일치), confirmedDate?(YYYY-MM-DD, Asia/Seoul), page?(기본 0), size?(기본 20, 최대 100). recordAt 내림차순·roundId 오름차순. 응답 {items, page, size, totalCount, counts}. counts는 검색 조건 적용 후 상태 필터 적용 전의 {total, calculated, confirmed, completed}다.
- 목록 항목: roundId(분배번호), securityId, companyId?, productName, companyName?, status, version, recordAt, confirmedAt?, payoutRequestId?, recipientCount(지급 예정액이 양수인 계좌 수), totalPayableAmount, totalPaidAmount, outstandingAmount.
- `GET /api/v1/distributions/{id}`: 목록 항목에 rightsHolderCount, eligibleQuantity, distributableAmount, issuerAmount?, history[{action, at}], _links를 추가한다. 서버 상태에 따라 확정 또는 지급 링크를 반환한다. 이력 action은 CONFIRMED, PAYOUT_REQUESTED, COMPLETED다. 이미 생성된 회차의 시각이 없으면 해당 이력을 생략한다. 금액·좌수는 정수 문자열이다.
- `POST /api/v1/distributions/{id}/confirmations`: {expectedVersion(0 이상 JSON 정수)}, Idempotency-Key 필수. CALCULATED인 양수 지급 회차를 잠그고 버전을 확인해 CONFIRMED로 전환한다. 200 {roundId, status, version, confirmedAt}. 상태·버전 불일치는 409다.
- 투자자 지급 예정액이 0원인 회차는 산정 시 COMPLETED가 된다. 화면에는 지급 대상 없음으로 표시하고 확정·지급 버튼을 표시하지 않는다.

### SEC-034 · POST /api/v1/securities/{id}/closeouts

- 서비스/담당: Broker / Broker + 팀원 2 · P1 · v1
- 목적: 신규 주문을 제한하고 미결 건을 정리해 종료 작업을 시작합니다.
- 요청: expectedVersion
- 응답: closeoutId, status, blockers[], statementHash?, operations[]
- 성공 HTTP: 202. `Location`으로 SEC-035 종료 상세를 조회한다.
- 처리: 신규 주문·체결 접수를 차단한다. 미체결 주문이나 활성 예약, 미결 체결·지급 등이 남으면 종료를 `BLOCKED`로 보류한다. 이번 시연에서는 투자자가 MTS-017로 미체결 잔량을 취소한다. 취소 시 미체결 예약만 해제하며, 이미 접수된 체결에 배정된 예약은 유지한다. 종료 요청에 의한 자동 취소 개시는 후속 범위다.
- 재개: 블록체인 작업 실행 설정이 활성화돼 있으면 종료 워커가 같은 종료 건의 보류 사유를 다시 확인한다. 사유가 모두 해소되면 이전 정지 단계(`PAUSING`)로 진행한다. 소각 이후 계좌부와 원장 대사가 완료돼야 종료를 확정한다.
- 오류: 공통 + COMMON 해당 코드 (04 참조)

### SEC-035 · GET /api/v1/closeouts/{id}

- 서비스/담당: Broker / Broker + 팀원 2 · P1 · v1
- 목적: 이전 정지, 소각 명세, 미결 사유와 종료 진행을 확인합니다.
- 요청: —
- 응답: closeoutId, status, blockers[], statementHash?, operations[], _links. 상태에 따라 승인 명세서 조회와 Owner 승인 등록 링크를 반환합니다.
- 성공 HTTP: 200
- 처리: `BLOCKED`이면 `blockers`에서 미체결 주문(`OPEN_ORDERS`)이나 활성 예약(`ACTIVE_RESERVATIONS`) 등 보류 사유를 확인한다. 보류 사유가 해소되면 같은 `closeoutId`로 진행 상태를 다시 조회한다.
- 오류: 공통 + COMMON 해당 코드 (04 참조)

### SEC-036 · POST /api/v1/closeouts/{id}/owner-approvals

- 서비스/담당: Broker / Broker + 팀원 2 · P1 · v1
- 목적: Owner가 제출한 최종 소각 명세 승인 거래 해시를 등록합니다.
- 요청: txHash
- 응답: closeoutId, status, ownerApprovalTxHash
- 성공 HTTP: 202
- 처리/요구사항 근거: 소각 승인 검증 후 Operator 소각, 대사 후 종료 · SEC-030
- 오류: 공통 + ISSUE/REDEEM 해당 코드 (04 참조)

### SEC-037 · GET /api/v1/reconciliation-cases

- 서비스/담당: Broker / Broker + 팀원 3 · P1 · v1
- 목적: 원장 실패, 장부 불일치와 복구 대기 사례를 조회합니다.
- 요청: status?, txHash?, page?, size?
- 응답: caseId, status, mismatchDetails, operationId, action, differenceCode, operationType, securityId, securityCode, _links
- 성공 HTTP: 200
- 처리/요구사항 근거: 수동 재처리·감사 이력, 원장 성공 시 DB만 복구 · SEC-031
- 오류: 공통 + TRADE/BC 해당 코드 (04 참조)

### SEC-062 · GET /api/v1/reconciliation-cases/{id}

- 대상: 활성 Broker STAFF
- 응답: SEC-037의 처리 건 한 건. 재처리 요건이 충족되고 처리 대기 작업이 없을 때만 `_links.retry`를 반환합니다.
- 성공 HTTP: 200

### SEC-038 · POST /api/v1/reconciliation-cases/{id}/retries

- 서비스/담당: Broker / Broker + 팀원 3 · P1 · v1
- 목적: 확정된 체결 이전의 DB 반영 실패 사례를 수동 재처리합니다.
- 요청: Idempotency-Key 헤더, reason(공백 불가, 최대 1,000자)
- 응답: caseId, status, mismatchDetails, operationId, action
- 성공 HTTP: 202
- 처리/요구사항 근거: 활성 Broker STAFF가 확정된 체결 이전의 DB 반영 실패(BC-007)만 접수합니다. 같은 사례의 대기 요청은 재사용합니다. 요청자·사유를 기록하고 기존 확정 증빙으로 원화·증권·예약을 한 트랜잭션에서 반영합니다. 대사가 일치하면 RESOLVED, 증빙이나 예약이 맞지 않으면 ON_HOLD입니다. 결과 불명(BC-005)은 기존 체인 작업에서 조회하며, 잔고 불일치(BC-008)는 조사 대상으로 유지합니다. · SEC-031
- 오류: 공통 + TRADE/BC 해당 코드 (04 참조)

### SEC-039 · POST /api/v1/broker/auth/login

- 서비스/담당: Broker / Broker · P0 · v2 추가
- 목적: 로그인
- 요청: loginId, password
- 응답: accessToken, expiresAt
- 성공 HTTP: 200
- 처리/요구사항 근거: 사전 등록된 활성 직원의 자격 증명을 확인하고 Broker JWT를 발급합니다.
- 오류: 공통 + AUTH 해당 코드 (04 참조)

### SEC-040 · POST /api/v1/broker/auth/logout

- 서비스/담당: Broker / Broker · P0 · v2 추가
- 목적: 로그아웃
- 요청: —
- 응답: —
- 성공 HTTP: 204
- 처리/요구사항 근거: 유효한 Broker JWT가 필요하며, 클라이언트가 토큰을 폐기합니다.
- 오류: 공통 + AUTH 해당 코드 (04 참조)

### SEC-041 · GET /api/v1/broker/auth/me

- 서비스/담당: Broker / Broker · P0 · v2 추가
- 목적: 현재 사용자 조회
- 요청: —
- 응답: userId(문자열), role, status
- 성공 HTTP: 200
- 처리/요구사항 근거: Broker JWT의 subject로 현재 직원 레코드를 조회합니다. 계정이 없으면 401 AUTH-004, 비활성 계정이면 403 AUTH-002를 반환합니다.
- 오류: 공통 + AUTH 해당 코드 (04 참조)

### SEC-042 · POST /api/v1/securities

- 서비스/담당: Broker / Broker + 팀원 1 · P1 · v2 추가
- 목적: 업무 종목 생성
- 요청: offeringId, securityCode(최대 100자), name(최대 200자). Idempotency-Key 헤더 필수.
- 응답: securityId, lifecycleStatus, version
- 성공 HTTP: 201
- 처리/요구사항 근거: 공모 상태가 FILING_APPROVED, PUBLISHED, OPEN, CLOSED, ALLOCATED, PAYMENT_CONFIRMED 중 하나일 때 생성 · P-15
- 초기 상태: PREPARING, NOT_OPEN, version 0, 공급량 0좌. 시연 매매 수수료율은 20bps(매수·매도 각 0.2%)를 저장한다.
- 유일성: 공모당 종목 하나, 종목 코드는 유일. 중복 공모 또는 종목 코드는 409.
- 오류: 공통 + TOKEN/IDENTITY 해당 코드 (04 참조)

### SEC-043 · POST /api/v1/securities/{id}/chain-registrations

- 서비스/담당: Broker / Broker + 팀원 1 · P1 · v2 추가
- 목적: Owner 배포 결과 등록
- 요청: factorySalt, tokenAddress, contractAddresses, creationTxHash, setupTxHashes[]. Idempotency-Key 헤더 필수.
- 응답: registrationId, operationId, status
- 성공 HTTP: 202. Location은 같은 종목의 SEC-052 경로.
- 처리/요구사항 근거: Owner 수동 배포 결과를 접수하고 검증 작업과 원본 데이터를 같은 트랜잭션에 저장한 뒤 202를 반환한다. 저장된 원본으로 재시작 후 검증을 이어간다. Owner 개인키는 서버에 두지 않는다.
- 오류: 공통 + TOKEN/IDENTITY 해당 코드 (04 참조)

### SEC-044 · POST /api/v1/securities/{id}/identity-registrations

- 서비스/담당: Broker / Broker + 팀원 1 · P1 · v2 추가
- 목적: 투자자 신원 등록
- 요청: accountId, verificationRecordId
- 응답: operationId, status
- 성공 HTTP: 202. `status`는 현재 `ON_HOLD`이며 `Location`은 `/api/v1/securities/{id}/control-operations/{operationId}`.
- 처리/요구사항 근거: 활성 계좌의 투자자에게 속한 유효한 `IDENTITY` 검증 기록과 활성 Sepolia 데모 주소 매핑을 확인한다. 동일 종목·주소 매핑의 별도 등록 시도는 409. 신원 등록과 체인 작업을 함께 저장하며, BC-003이 ONCHAINID·클레임과 권한을 확인한 뒤 제출한다.
- 오류: 공통 + TOKEN/IDENTITY 해당 코드 (04 참조)

### SEC-045 · POST /api/v1/securities/{id}/transfer-restrictions

- 서비스/담당: Broker / Broker + 팀원 1 · P1 · v2 추가
- 목적: 동결 또는 해제
- 요청: accountId, restrictionType, quantity?, reason, expectedVersion
- 응답: operationId, status
- 성공 HTTP: 실행 활성화 후 202. 업무 컨트랙트 배포 정보와 실행 권한이 확인될 때까지 503 COMMON-009를 반환하고 작업 생성과 체인 전송을 하지 않는다.
- 처리/요구사항 근거: `restrictionType`은 `FREEZE`, `UNFREEZE`, `FREEZE_PARTIAL`, `UNFREEZE_PARTIAL`. 부분 동결·해제는 양의 uint256 좌수 문자열을 요구하며 전체 동결·해제에서는 수량을 생략한다.
- 오류: 공통 + TOKEN/IDENTITY 해당 코드 (04 참조)

### SEC-046 · POST /api/v1/securities/{id}/trading-suspensions

- 서비스/담당: Broker / Broker + 팀원 1 · P1 · v2 추가
- 목적: 거래 정지
- 요청: reason, expectedVersion
- 응답: operationId, status
- 성공 HTTP: 202. `status`는 현재 `ON_HOLD`이며 `Location`은 `/api/v1/securities/{id}/control-operations/{operationId}`.
- 처리/요구사항 근거: `ISSUED`이고 거래 상태가 `OPEN`인 종목의 버전을 확인한다. 거래 상태를 `SUSPENDED`로 변경하고 정지 작업을 같은 트랜잭션에서 저장한다. 신규 주문은 즉시 차단하며 온체인 정지는 BC-014가 업무 컨트랙트와 실행 권한을 확인할 때까지 보류한다. 온체인 제출 전에는 종목 상태와 실행 권한을 다시 확인한다.
- 오류: 공통 + TOKEN/IDENTITY 해당 코드 (04 참조)

### SEC-047 · POST /api/v1/securities/{id}/trading-resumptions

- 서비스/담당: Broker / Broker + 팀원 1 · P1 · v2 추가
- 목적: 거래 재개
- 요청: reason, expectedVersion
- 응답: operationId, status
- 성공 HTTP: 실행 활성화 후 202. 업무 컨트랙트 배포 정보와 실행 권한이 확인될 때까지 503 COMMON-009를 반환하며, 재개 작업을 저장하지 않고 신규 주문 차단을 유지한다.
- 처리/요구사항 근거: `ISSUED`이고 거래 상태가 `SUSPENDED`인 종목만 재개 대상이다. 종료 중이거나 버전이 일치하지 않으면 409. BC-014가 온체인 성공을 확정한 후 신규 주문을 허용한다.
- 오류: 공통 + TOKEN/IDENTITY 해당 코드 (04 참조)

SEC-044~047은 `Idempotency-Key`가 필수다. SEC-045~047의 `reason`은 공백이 아닌 최대 500자다.

SEC-044·046의 `Location`은 활성 Broker 직원용 `GET /api/v1/securities/{id}/control-operations/{operationId}`를 가리킨다. 응답은 `operationId`, 작업 `status`, `phase`, 현재 종목 `tradingStatus`를 포함한다.

### SEC-048 · POST /api/v1/investors/{id}/verifications

- 서비스/담당: Broker / Broker + 팀원 1 · P1 · v2 추가
- 목적: 모의 투자자 검증
- 요청: verificationType, outcome(VERIFIED 또는 REJECTED), expiresAt?(미래 UTC 시각). Idempotency-Key 헤더 필수.
- 응답: verificationRecordId, status
- 성공 HTTP: 201
- 처리/요구사항 근거: 활성 Broker 직원이 기존 투자자의 모의 검증 결과를 처리자·처리 시각과 함께 Broker DB에 저장한다.
- 오류: 공통 + TOKEN/IDENTITY 해당 코드 (04 참조)

### SEC-049 · POST /api/v1/accounts/{id}/wallet-bindings

- 서비스/담당: Broker / Broker + 팀원 1 · P1 · v2 추가
- 목적: 데모 주소 매핑
- 요청: chainId(Sepolia 11155111), walletAddress. Idempotency-Key 헤더 필수.
- 응답: bindingId, status
- 성공 HTTP: 202. `Location` 헤더는 반환하지 않는다. 매핑 결과는 응답의 `bindingId`와 `status`로 확인한다. 이번 범위에서는 별도의 직원용 매핑 조회 API를 제공하지 않는다.
- 처리/요구사항 근거: `BROKER_WALLET_BINDING_OPERATOR_IDS`에 콤마로 지정된 활성 Broker 직원만 호출할 수 있다. 기존 활성 증권계좌에 설정한 암호화 데모 키스토어에서 확인한 주소와 요청 주소가 일치하면, 공개 주소를 소문자로 정규화하여 Broker DB에 저장한다. 계좌별 키스토어 경로와 비밀번호는 `BLOCKCHAIN_DEMO_ACCOUNT_<계좌 UUID를 대문자와 밑줄로 표기>_KEYSTORE_PATH` 및 `_KEYSTORE_PASSWORD`로 주입하며, 키 소재는 DB에 저장하지 않는다.
- 중복: 같은 체인에서 활성 계좌 매핑 또는 활성 주소 매핑이 이미 존재하면 409. 동일 멱등 요청은 최초 응답을 반환한다.
- 오류: 공통 + 주소 불일치 422 IDENTITY-005, 키스토어 이용 불가 503 COMMON-009 (04 참조)

### SEC-050 · GET /api/v1/securities

- 서비스/담당: Broker / Broker + 팀원 1 · P1 · v2 추가
- 목적: 종목 목록
- 요청: lifecycleStatus?, tradingStatus?, securityCode?, name?, from?(거래 개시 시각 포함), until?(미포함), page?(기본 0), size?(기본 20, 1~100)
- 응답: items, page, size, totalCount. 각 항목은 SEC-051과 동일합니다.
- 성공 HTTP: 200
- 처리/요구사항 근거: 활성 Broker 직원. 종목 코드 오름차순으로 정렬한다.
- 오류: 공통 + TOKEN/IDENTITY 해당 코드 (04 참조)

### SEC-051 · GET /api/v1/securities/{id}

- 서비스/담당: Broker / Broker + 팀원 1 · P1 · v2 추가
- 목적: 종목 상세
- 요청: —
- 응답: securityId, securityCode, name, lifecycleStatus, tradingStatus, version, tradingOpenedAt?, closeoutId?, closeoutStatus?, issuedQuantity?, activeQuantity?, extinguishedQuantity?, holderCount, _links
- 성공 HTTP: 200
- 처리/요구사항 근거: 활성 Broker 직원. 좌수는 원장 기준 정수 문자열입니다. 준비 상태 종목에 `_links.registerChain`을 반환합니다. 거래 및 컨트랙트 등록 요청에서 상태와 업무 조건을 다시 확인합니다. 종목을 찾을 수 없으면 404.
- 오류: 공통 + TOKEN/IDENTITY 해당 코드 (04 참조)

### SEC-052 · GET /api/v1/securities/{id}/chain-registration

- 서비스/담당: Broker / Broker + 팀원 1 · P1 · v2 추가
- 목적: 컨트랙트 등록 조회
- 요청: —
- 응답: operationId, operationStatus, registrations[], status, failureCode?. registrations[]의 각 요소는 registrationId, contractType, contractAddress, status, deploymentTxHash?, verifiedBlockHash?를 반환한다.
- 성공 HTTP: 200. 해당 종목의 등록 요청이 아직 없으면 404.
- 처리/요구사항 근거: 팀원1
- 오류: 공통 + TOKEN/IDENTITY 해당 코드 (04 참조)

### SEC-053 · GET /api/v1/securities/{id}/identity-registrations

- 서비스/담당: Broker / Broker + 팀원 1 · P1 · v2 추가
- 목적: 종목별 투자자 신원 등록 목록
- 요청: status? (PENDING, REGISTERED, VERIFIED, FAILED, REVOKED), page (0 이상, 기본 0), size (1~100, 기본 20)
- 응답: items, page, size, totalCount. items 요소는 accountId, status, verifiedAt(미확인 시 null)이다.
- 성공 HTTP: 200. 조건에 맞는 등록 기록이 없으면 빈 목록을 반환한다.
- 처리/요구사항 근거: 활성 Broker 직원만 조회한다. 계좌 ID와 등록 ID 오름차순으로 정렬하고, totalCount에는 상태 필터 적용 후의 전체 건수를 반환한다.
- 오류: 잘못된 입력 400 COMMON-001, 인증 없음 401, 직원 권한 없음 403 COMMON-003, 종목 없음 404 COMMON-004.

### SEC-054 · GET /api/v1/issuances/{id}/manifest

- 서비스/담당: Broker / Broker + 팀원 2 · P1 · v2 추가
- 목적: 발행 승인 명세 조회
- 요청: —
- 응답: workKey, tokenAddress, approvedTotal, addresses[], amounts[], allocationHash
- 성공 HTTP: 200
- 처리/요구사항 근거: 팀원2; 직원/Owner 운영자 전용
- 오류: 공통 + ISSUE/REDEEM 해당 코드 (04 참조)

### SEC-055 · GET /api/v1/closeouts/{id}/manifest

- 서비스/담당: Broker / Broker + 팀원 2 · P1 · v2 추가
- 목적: 소각 승인 명세 조회
- 요청: —
- 응답: workKey, tokenAddress, approvedTotal, addresses[], amounts[], statementHash
- 성공 HTTP: 200
- 처리/요구사항 근거: 팀원2; 직원/Owner 운영자 전용
- 오류: 공통 + COMMON 해당 코드 (04 참조)

### SEC-056 · GET /api/v1/offerings/{id}/allocation-runs

- 서비스/담당: Broker / Broker · P1 · v2 추가
- 목적: 배정 결과
- 요청: —
- 응답: allocationRunId, validQuantity, allocatedTotal, status. `validQuantity`는 배정 전 유효 청약 좌수 합계이고, `allocatedTotal`은 실제 배정 좌수 합계다. 두 값은 좌 단위 JSON 정수 문자열로 반환한다.
- 성공 HTTP: 200
- 처리: 활성 Broker 직원이 공모별 최신 배정 실행 결과를 조회한다.
- 오류: 배정 결과가 없으면 404 COMMON-004를 반환한다. 그 밖의 오류는 공통 오류 코드를 따른다(04 참조).

### SEC-057 · GET /api/v1/offerings/{id}/payment-reconciliations

- 서비스/담당: Broker / Broker · P1 · v2 추가
- 목적: 납입 결과
- 요청: —
- 응답: settlementId, validPaidQuantity, refundedAmount, status
- 성공 HTTP: 200
- 처리/요구사항 근거: Broker
- 오류: 공통 + OFFER 해당 코드 (04 참조)

### SEC-058 · GET /api/v1/electronic-registrations/{id}

- 서비스/담당: Broker / Broker · P1 · v2 추가
- 목적: 전자등록 결과
- 요청: —
- 응답: registrationId, approvedQuantity?, status
- 성공 HTTP: 200
- 처리/요구사항 근거: Broker
- 오류: 공통 + COMMON 해당 코드 (04 참조)

### SEC-059 · GET /api/v1/performance-reports

- 서비스/담당: Broker / Broker · P2 · v2 추가
- 목적: 실적 목록
- 요청: status?, page?(기본 0), size?(기본 20, 최대 100)
- 응답: items[{reportId, projectId, companyId?, securityId?, reviewStatus, periodStart, periodEnd, submittedAt, decidedAt?, reason?, productName?}], page, size, totalCount. 제출 시각 내림차순·ID 오름차순.
- 성공 HTTP: 200
- 처리/요구사항 근거: Broker
- 오류: 공통 + COMMON 해당 코드 (04 참조)

### SEC-060 · GET /api/v1/performance-reports/{id}

- 서비스/담당: Broker / Broker · P2 · v2 추가
- 목적: 실적 상세
- 요청: —
- 응답: 목록 항목의 필드와 summary, documentIds[], _links. 실적 상태와 산정 회차 존재 여부에 따라 검토나 산정 링크를 반환합니다. 증빙 파일은 Issuer가 보관합니다.
- 성공 HTTP: 200
- 처리/요구사항 근거: Broker
- 오류: 공통 + COMMON 해당 코드 (04 참조)

### SEC-063·064 · 투자자 증권계좌 조회

- `GET /api/v1/investor-onboarding/accounts`는 Broker에 생성된 증권계좌를 조회합니다. `securityId?`, `stage?`, `page?`, `size?`로 필터링할 수 있습니다. 필터가 없으면 검증 전이거나 지갑이 없는 계좌도 포함합니다.
- `GET /api/v1/investor-onboarding/accounts/{id}`는 `securityId?`를 받아 해당 계좌를 같은 형식으로 반환합니다. 신원 등록 상태는 지정 종목과 유효한 Sepolia 지갑 매핑의 등록 상태입니다.
- 응답 항목은 계좌·투자자 ID, 계좌 상태, 최신 신원 검증 ID와 결과·만료일, 유효한 지갑 주소와 상태, 신원 등록 상태, 진행 단계, `_links`입니다. 만료된 검증은 `EXPIRED`로 표시합니다.
- 검증을 기록할 수 있거나 운영자에게 지갑 매핑 권한이 있거나 종목 신원 등록의 선행 조건을 만족하면 해당 작업 링크를 반환합니다. 변경 요청은 기존 승인 조건과 멱등성 검사를 적용합니다.
- 활성 Broker 직원만 조회할 수 있습니다.

### SEC-065~067 · 체인 작업 조회

- `GET /api/v1/chain-operations`는 `securityId?`, `operationType?`, `status?`, `page?`, `size?`를 받으며 작업 등록 시각이 최신인 순서로 반환합니다.
- `GET /api/v1/chain-operations/{id}`는 작업 정보, 실패 코드, 작업 단계, 제출 시도 목록을 반환합니다. 공개 서명 주소는 EIP-55 표기이며 nonce와 블록 번호는 문자열입니다.
- `GET /api/v1/chain-transaction-attempts/{txHash}`는 `0x`와 64자리 16진수로 이루어진 전체 거래 해시를 대소문자 구분 없이 비교합니다. 응답은 일치한 `attemptId`와 소속 `operationId`입니다. 형식 오류는 400, 일치하는 기록이 없으면 404입니다.
- 활성 Broker 직원만 조회할 수 있습니다.

## MTS (29개)

| ID | Method | 경로 | 기능 | 개발 담당 | 우선순위 |
|---|---|---|---|---|---|
| MTS-001 | GET | /api/v1/accounts | 로그인한 투자자에게 연결된 모의 증권계좌를 조회합니다. | MTS | P1 |
| MTS-002 | GET | /api/v1/accounts/{id}/cash-balances | 본인 계좌의 사용 가능·예약·출금 가능 원화를 확인합니다. | MTS | P1 |
| MTS-003 | GET | /api/v1/offerings | 공개된 공모 상품을 목록에서 탐색합니다. | MTS | P2 |
| MTS-004 | GET | /api/v1/offerings/{id} | 개별 공모의 조건, 위험 요약, 투자설명서 버전을 확인합니다. | MTS | P2 |
| MTS-005 | POST | /api/v1/offerings/{id}/disclosure-acknowledgments | 투자설명서 확인을 기록하고 청약 자격을 점검합니다. | MTS | P1 |
| MTS-006 | POST | /api/v1/offerings/{id}/subscriptions | 본인 계좌로 청약을 신청하고 증거금을 예약합니다. | MTS | P1 |

| ID | Method | 경로 | 기능 | 개발 담당 | 우선순위 |
|---|---|---|---|---|---|
| MTS-007 | GET | /api/v1/subscriptions | 본인의 청약 내역을 공모와 상태별로 조회합니다. | MTS | P1 |
| MTS-008 | GET | /api/v1/subscriptions/{id} | 특정 청약의 배정 좌수, 납입 및 환불 결과를 확인합니다. | MTS | P1 |
| MTS-009 | GET | /api/v1/positions | 본인의 종목별 확정 보유 좌수와 예약량을 조회합니다. | MTS | P1 |
| MTS-010 | GET | /api/v1/positions/{securityId} | 특정 종목의 확정 잔고와 매도 가능 좌수를 확인합니다. | MTS | P1 |
| MTS-011 | GET | /api/v1/tradable-securities | 현재 주문할 수 있는 종목을 조회합니다. | MTS | P1 |
| MTS-012 | GET | /api/v1/tradable-securities/{id} | 특정 종목의 주문 가능 조건과 수수료율을 조회합니다. | MTS | P1 |
| MTS-013 | POST | /api/v1/order-validations | 주문 전에 가용 잔고·주문 가능 좌수·예상 수수료를 확인합니다. | MTS | P1 |
| MTS-014 | POST | /api/v1/orders | 본인 계좌로 매수·매도 주문을 접수합니다. | MTS | P1 |
| MTS-015 | GET | /api/v1/orders | 본인의 주문 목록을 조회합니다. | MTS | P1 |
| MTS-016 | GET | /api/v1/orders/{id} | 개별 주문의 체결량, 미체결량과 예약 상태를 확인합니다. | MTS | P1 |
| MTS-017 | POST | /api/v1/orders/{id}/cancellations | 개별 주문의 미체결 잔량을 취소합니다. | MTS | P1 |
| MTS-018 | GET | /api/v1/executions | 본인이 참여한 체결을 주문·종목별로 조회합니다. | MTS | P1 |
| MTS-019 | GET | /api/v1/executions/{tradeId} | 개별 체결의 원화 결제와 권리 이전 확정 여부를 확인합니다. | MTS | P1 |
| MTS-020 | GET | /api/v1/distributions | 참여한 분배 회차와 지급 상태를 목록으로 조회합니다. | MTS | P2 |
| MTS-021 | GET | /api/v1/distributions/{id} | 개별 분배 회차의 본인 기준 좌수와 지급액을 확인합니다. | MTS | P2 |
| MTS-022 | GET | /api/v1/rights-extinguishments | 본인 보유 권리가 최종 소멸한 종목과 좌수를 확인합니다. | MTS | P1 |
| MTS-023 | POST | /api/v1/auth/signup | 회원가입 | MTS | P0 |
| MTS-024 | POST | /api/v1/auth/login | 로그인 | MTS | P0 |
| MTS-025 | POST | /api/v1/auth/logout | 로그아웃 | MTS | P0 |
| MTS-026 | GET | /api/v1/auth/me | 현재 사용자 조회 | MTS | P0 |
| MTS-027 | POST | /api/v1/accounts | 모의 증권계좌 개설 | MTS | P1 |
| MTS-028 | POST | /api/v1/accounts/{id}/pin-registrations | 기존 계좌 비밀번호 최초 등록 | MTS | P1 |
| MTS-029 | POST | /api/v1/accounts/{id}/pin-verifications | 본인 계좌 비밀번호 검증 | MTS | P1 |

### MTS-001 · GET /api/v1/accounts

- 서비스/담당: MTS / MTS · P1 · v1
- 목적: 로그인한 투자자에게 연결된 모의 증권계좌를 조회합니다.
- 요청: —
- 응답: accountId, status, subscriptionEnabled, tradingEnabled, pinRegistered
- 성공 HTTP: 200
- 처리/요구사항 근거: 로그인 투자자에게 연결된 유일한 Broker 계좌를 조회한다. 계좌 개설 전에는 404를 반환하며, 폐쇄 계좌도 기존 계좌로 조회한다.
- 오류: 공통 + TOKEN/IDENTITY 해당 코드 (04 참조)

### MTS-002 · GET /api/v1/accounts/{id}/cash-balances

- 서비스/담당: MTS / MTS · P1 · v1
- 목적: 본인 계좌의 사용 가능·예약·출금 가능 원화를 확인합니다.
- 요청: —
- 응답: availableAmount, withdrawableAmount, reservedAmount
- 성공 HTTP: 200
- 조회 기준: 본인 계좌의 사용 가능액은 확정 원화에서 예약 원화를 뺀 값입니다. 별도 출금 제한이 없는 데모에서 출금 가능액은 사용 가능액과 같습니다. 원화 잔고 행이 없는 본인 계좌는 0원을 반환합니다.
- 처리/요구사항 근거: 본인 계좌 상태·예수금 · MTS-003·004
- 오류: 공통 + TRADE/BC 해당 코드 (04 참조)

### MTS-003 · GET /api/v1/offerings

- 서비스/담당: MTS / MTS · P2 · v1
- 목적: 공개된 공모 상품을 목록에서 탐색합니다.
- 요청: status?, page(기본 0), size(기본 20, 1~100).
- 응답: {items, page, size, totalCount}. 항목은 MTS-004와 동일하다. 공개 시각 내림차순, 같은 시각은 ID 오름차순이다.
- 성공 HTTP: 200
- 인증: MTS Bearer JWT가 필요하다. MTS가 현재 사용자 계정이 ACTIVE인지 확인한 뒤 Broker를 호출한다. 별도의 증권계좌 개설은 조회 요건에 포함되지 않는다.
- 공개 범위: Broker의 공개 이력이 있는 공모만 표시한다. 모집 마감·배정·납입 확정·완료·취소된 공모도 포함하며, 미공개 상태는 필터를 지정해도 노출하지 않는다. 알 수 없는 상태값은 400이다.
- 내부 연동: Broker의 `GET /api/v1/internal/mts/offerings` 및 `GET /api/v1/internal/mts/offerings/{id}`를 기존 `MTS_BROKER_SERVICE_TOKEN`으로 호출한다.
- 오류: 400 COMMON-001(필터·페이지 입력), 401 AUTH-003·004·005, 403 AUTH-002, 500 COMMON-999(Broker 요청·응답 계약 오류), 503 COMMON-009(Broker 일시 장애).

### MTS-004 · GET /api/v1/offerings/{id}

- 서비스/담당: MTS / MTS · P2 · v1
- 목적: 개별 공모의 조건, 위험 요약, 투자설명서 버전을 확인합니다.
- 요청: —
- 응답: offeringId, title, unitPrice, targetQuantity, riskSummary, disclosureVersion, opensAt, closesAt. 단가와 목표 좌수는 문자열, 위험 요약이 저장되지 않았으면 null이다.
- 성공 HTTP: 200
- 인증·공개 범위: MTS-003과 같다. 미공개 공모와 없는 공모는 모두 404 COMMON-004를 반환한다.
- 투자설명서 버전은 MTS-005가 확인하는 Broker 공모의 같은 disclosure_version 필드에서 읽는다. 청약 접수·자격 판정은 기존 MTS-005·006의 모집 기간과 상태 조건을 따른다.
- 오류: 400 COMMON-001(ID 형식), 401 AUTH-003·004·005, 403 AUTH-002, 404 COMMON-004, 500 COMMON-999, 503 COMMON-009.

### MTS-005 · POST /api/v1/offerings/{id}/disclosure-acknowledgments

- 서비스/담당: MTS / MTS · P1 · v1
- 목적: 투자설명서 확인을 기록하고 청약 자격을 점검합니다.
- 요청: accountId, disclosureVersion. Idempotency-Key 헤더 필수.
- 응답: acknowledgmentId, eligible, reasonCodes[], checkedAt
- 성공 HTTP: 201
- 처리/요구사항 근거: 본인 계좌로 최신 공개 설명서에 대한 확인을 저장하고 계좌 상태·청약 허용 여부·접수 기간·투자자별 한도를 점검한다. 버전이 다르면 422 OFFER-004를 반환하며 확인을 저장하지 않는다.
- 오류: 공통 + TOKEN/IDENTITY 해당 코드 (04 참조)

#### MTS 청약·소멸 Broker 내부 연동 (#117)

MTS-006·007·008·022는 기존 MTS 투자자 JWT로 인증한다. MTS는 JWT subject를 `X-Mts-User-Id`로 전달하고, Broker 내부의 같은 경로에 `/api/v1/internal/mts` 접두사를 사용한다. 서버 간 요청은 `MTS_BROKER_SERVICE_TOKEN`을 Bearer 토큰으로 사용한다. 토큰은 MTS와 Broker 서버에만 설정한다. Broker가 계좌 소유권과 업무 조건을 검증하고 청약과 증거금 예약을 한 트랜잭션에 적용한다. MTS-006 성공 시 `Location`은 본인 청약 상세를 가리킨다.

MTS-007·022 목록 기본값은 `page=0`과 `size=20`이다. MTS-008은 경로 ID로 조회한다. 배정·납입 전에는 관련 필드가 null이며, 소멸 이력은 소각과 계좌부 대사가 완료된 건만 반환한다.

### MTS-006 · POST /api/v1/offerings/{id}/subscriptions

- 서비스/담당: MTS / MTS · P1 · v1
- 목적: 본인 계좌로 청약을 신청하고 증거금을 예약합니다.
- 요청: accountId, quantity, acknowledgmentId
- 응답: subscriptionId, status, quantity, requiredMargin
- 성공 HTTP: 201
- 처리/요구사항 근거: 같은 투자자·공모에 유효한 청약은 한 건만 접수합니다. 동일한 멱등 요청은 기존 결과를 반환합니다. 신청 수량 한도 확인 후 증거금을 예약합니다. · MTS-008
- 오류: 공통 + OFFER 해당 코드 (04 참조)

### MTS-007 · GET /api/v1/subscriptions

- 서비스/담당: MTS / MTS · P1 · v1
- 목적: 본인의 청약 내역을 공모와 상태별로 조회합니다.
- 요청: offeringId?, status?
- 응답: subscriptionId, offeringId?, offeringTitle?, quantity, allocatedQuantity?, paymentStatus, refundAmount?, status
- 성공 HTTP: 200
- 처리/요구사항 근거: 본인 청약·배정·납입·환불 · MTS-009·010
- 오류: 공통 + OFFER 해당 코드 (04 참조)

### MTS-008 · GET /api/v1/subscriptions/{id}

- 서비스/담당: MTS / MTS · P1 · v1
- 목적: 특정 청약의 배정 좌수, 납입 및 환불 결과를 확인합니다.
- 요청: offeringId?, status?
- 응답: subscriptionId, offeringId?, offeringTitle?, quantity, allocatedQuantity?, paymentStatus, refundAmount?, status
- 성공 HTTP: 200
- 처리/요구사항 근거: 본인 청약·배정·납입·환불 · MTS-009·010
- 오류: 공통 + OFFER 해당 코드 (04 참조)

### MTS-009 · GET /api/v1/positions

- 서비스/담당: MTS / MTS · P1 · v1
- 목적: 본인의 종목별 확정 보유 좌수와 예약량을 조회합니다.
- 요청: accountId?, page?, size?
- 응답: securityId, confirmedQuantity, reservedQuantity, availableQuantity, asOf
- 조회 기준: accountId 생략 시 본인의 활성 계좌를 사용합니다. availableQuantity는 확정 좌수에서 예약 좌수를 뺀 값이며, asOf는 조회 기준 시각입니다.
- 성공 HTTP: 200
- 처리/요구사항 근거: 최초·거래 후 확정 보유량 · MTS-011·018
- 오류: 공통 + TRADE/BC 해당 코드 (04 참조)

### MTS-010 · GET /api/v1/positions/{securityId}

- 서비스/담당: MTS / MTS · P1 · v1
- 목적: 특정 종목의 확정 잔고와 매도 가능 좌수를 확인합니다.
- 요청: accountId?
- 응답: securityId, confirmedQuantity, reservedQuantity, availableQuantity, asOf
- 조회 기준: 계좌 선택은 MTS-009와 동일합니다. 지정 계좌에 해당 종목의 잔고 기록이 없으면 404입니다.
- 성공 HTTP: 200
- 처리/요구사항 근거: 최초·거래 후 확정 보유량 · MTS-011·018
- 오류: 공통 + TRADE/BC 해당 코드 (04 참조)

### MTS-011 · GET /api/v1/tradable-securities

- 서비스/담당: MTS / MTS · P1 · v1
- 목적: 현재 주문할 수 있는 종목을 조회합니다.
- 요청: status?(기본 OPEN), page?, size?
- 응답: securityId, tradingStatus, orderConditions, feeRateBps
- 조회 기준: 기본 목록은 발행 완료되고 거래가 열린 종목입니다. orderConditions는 minimumQuantity, minimumLimitPrice를 문자열로 반환합니다.
- 성공 HTTP: 200
- 처리/요구사항 근거: 거래 종목·조건 · MTS-012
- 오류: 공통 + TRADE/BC 해당 코드 (04 참조)

### MTS-012 · GET /api/v1/tradable-securities/{id}

- 서비스/담당: MTS / MTS · P1 · v1
- 목적: 특정 종목의 주문 가능 조건과 수수료율을 조회합니다.
- 요청: —
- 응답: securityId, tradingStatus, orderConditions, feeRateBps
- 조회 기준: 요청한 종목의 현재 거래 상태와 주문 조건을 반환합니다.
- 성공 HTTP: 200
- 처리/요구사항 근거: 거래 종목·조건 · MTS-012
- 오류: 공통 + TRADE/BC 해당 코드 (04 참조)

### MTS-013 · POST /api/v1/order-validations

- 서비스/담당: MTS / MTS · P1 · v1
- 목적: 주문 전에 가용 잔고·주문 가능 좌수·예상 수수료를 확인합니다.
- 요청: accountId, securityId, side, quantity, limitPrice
- 응답: eligible, estimatedFee, requiredCash?, availableQuantity?, reasonCodes[]
- 성공 HTTP: 200
- 처리/요구사항 근거: 본인 계좌의 거래 가능 여부와 종목의 거래 상태를 점검한다. 매수는 가용 예수금과 수수료를 포함한 필요 금액을, 매도는 확정 잔고에서 예약 좌수를 뺀 가용 좌수를 비교한다. 예상 수수료는 종목 수수료율을 적용해 원 단위로 버린다. 주문 불가도 eligible=false 및 reasonCodes를 HTTP 200으로 반환한다. 잔고 예약은 실제 주문에서 처리한다.
- 오류: 공통 + TOKEN/IDENTITY 해당 코드 (04 참조)

### MTS-014 · POST /api/v1/orders

- 서비스/담당: MTS / MTS · P1 · v1
- 목적: 본인 계좌로 매수·매도 주문을 접수합니다.
- 요청: accountId, securityId, side, quantity, limitPrice
- 응답: orderId, status, filledQuantity, remainingQuantity, reservedQuantity?, reservedCash?, limitPrice?, estimatedFee?, version
- 성공 HTTP: 202
- 처리/요구사항 근거: 직원 수동 체결 데모에서는 Broker가 주문과 자산 예약을 함께 커밋하면 주문을 OPEN으로 처리합니다. 매수는 지정가 × 좌수에 매수 수수료를 더한 원화, 매도는 주문 좌수를 예약합니다. Idempotency-Key 필수 · MTS-014·015
- 오류: 공통 + TRADE/BC 해당 코드 (04 참조)

### MTS-015 · GET /api/v1/orders

- 서비스/담당: MTS / MTS · P1 · v1
- 목적: 본인의 주문 목록을 조회합니다.
- 요청: status?, page?, size?
- 응답: orderId, status, filledQuantity, remainingQuantity, reservedQuantity?, reservedCash?, limitPrice?, estimatedFee?, version
- 성공 HTTP: 200
- 처리/요구사항 근거: 잔고 예약과 모의 거래소 전달 · MTS-014·015
- 오류: 공통 + TRADE/BC 해당 코드 (04 참조)

### MTS-016 · GET /api/v1/orders/{id}

- 서비스/담당: MTS / MTS · P1 · v1
- 목적: 개별 주문의 지정가, 예상 수수료, 체결량, 미체결량과 예약 상태를 확인합니다.
- 요청: —
- 응답: orderId, status, filledQuantity, remainingQuantity, reservedQuantity?, reservedCash?, limitPrice?, estimatedFee?, version
- 성공 HTTP: 200
- 처리/요구사항 근거: 잔고 예약과 모의 거래소 전달 · MTS-014·015
- `limitPrice`는 주문에 저장된 1좌당 원화 지정가다. `estimatedFee`는 최초 주문 수량 × 지정가 × 종목별 수수료율을 적용해 원 단위로 버린 값이다. 실제 체결 수수료와 구분한다. 구버전 응답 또는 이전 멱등 응답의 재전송에서는 두 필드가 없거나 null일 수 있다.
- 오류: 공통 + TRADE/BC 해당 코드 (04 참조)

### MTS-017 · POST /api/v1/orders/{id}/cancellations

- 서비스/담당: MTS / MTS · P1 · v1
- 목적: 개별 주문의 미체결 잔량을 취소합니다.
- 요청: expectedVersion, Idempotency-Key 헤더
- 응답: cancellationId, status, canceledQuantity, pendingSettlementQuantity
- 성공 HTTP: 202
- 처리/요구사항 근거: 조회한 version으로 요청합니다. 버전이 다르거나 취소 가능 잔량이 없으면 409입니다. 미체결 잔량과 해당 예약만 해제하고 결제 대기 중인 체결 예약은 유지합니다. 직원 수동 체결 데모에서는 취소와 예약 해제를 한 트랜잭션에서 완료합니다. · MTS-015
- 오류: 공통 + TRADE/BC 해당 코드 (04 참조)

### MTS-018 · GET /api/v1/executions

- 서비스/담당: MTS / MTS · P1 · v1
- 목적: 본인이 참여한 체결을 주문·종목별로 조회합니다.
- 요청: orderId?, securityId?, status?, page?, size?
- 응답: tradeId, quantity, price, executedAt, cashStatus, rightsTransferStatus, ledgerStatus
- 성공 HTTP: 200
- 처리/요구사항 근거: 본인 체결 및 결제·권리 이전 · MTS-016·017
- 조회 기준: 매수·매도 주문 중 본인 소유 주문이 있는 체결만 반환합니다. orderId 필터는 본인 주문에 적용하고, status는 체결 업무 상태입니다. 세 처리 상태는 Broker의 체결 조회와 같은 기준을 사용합니다.
- 오류: 공통 + TRADE/BC 해당 코드 (04 참조)

### MTS-019 · GET /api/v1/executions/{tradeId}

- 서비스/담당: MTS / MTS · P1 · v1
- 목적: 개별 체결의 원화 결제와 권리 이전 확정 여부를 확인합니다.
- 요청: — (경로의 tradeId 사용)
- 응답: tradeId, quantity, price, executedAt, cashStatus, rightsTransferStatus, ledgerStatus
- 성공 HTTP: 200
- 처리/요구사항 근거: 본인 체결 및 결제·권리 이전 · MTS-016·017
- 조회 기준: 본인이 매수자 또는 매도자인 체결만 조회할 수 있습니다. 조회할 수 없는 체결은 404입니다.
- 오류: 공통 + TRADE/BC 해당 코드 (04 참조)

### MTS-020 · GET /api/v1/distributions

- 서비스/담당: MTS / MTS · P2 · v1
- 목적: 참여한 분배 회차와 지급 상태를 목록으로 조회합니다.
- 요청: securityId?, page(기본 0), size(기본 20, 1~100).
- 응답: {items, page, size, totalCount}. 항목은 MTS-021과 동일하다. 기준 시각 내림차순, 같은 시각은 roundId 오름차순이다.
- 성공 HTTP: 200. 본인 분배 내역이 없으면 빈 목록이다.
- 처리: 활성 MTS 계정의 JWT 사용자 ID로 Broker가 본인 모의 증권계좌를 확인한다. 저장된 회차별 분배 명세만 조회하며 폐쇄된 계좌의 이력도 포함한다.
- 인증·연동: MTS JWT를 사용한다. 서버 간 호출은 MTS 서비스 토큰과 JWT에서 가져온 X-Mts-User-Id로 Broker의 /api/v1/internal/mts/distributions를 조회한다.
- 오류: 400 COMMON-001, 401 AUTH-003·004·005, 403 AUTH-002, 500 COMMON-999, 503 COMMON-009.

### MTS-021 · GET /api/v1/distributions/{id}

- 서비스/담당: MTS / MTS · P2 · v1
- 목적: 개별 분배 회차의 본인 기준 좌수와 지급액을 확인합니다.
- 요청: id(회차 UUID), securityId?.
- 응답: roundId, recordAt, eligibleQuantity(좌수 문자열), payableAmount(원화 문자열), paymentStatus(PENDING·PAID·ZERO_AMOUNT·FAILED).
- 성공 HTTP: 200
- 처리: MTS-020과 같은 권한으로 본인 계좌의 해당 회차 명세를 조회한다. 좌수·지급 예정액은 기준일 명세의 저장값, 지급 상태는 분배 명세 행의 현재 상태다.
- 오류: MTS-020 공통 오류. 회차가 없거나 본인 명세가 없거나 securityId가 해당 회차와 다르면 동일한 404 COMMON-004를 반환한다.

### MTS-022 · GET /api/v1/rights-extinguishments

- 서비스/담당: MTS / MTS · P1 · v1
- 목적: 본인 보유 권리가 최종 소멸한 종목과 좌수를 확인합니다.
- 요청: securityId?
- 응답: securityId, extinguishedQuantity, extinguishedAt, status
- 성공 HTTP: 200
- 처리/요구사항 근거: 본인 소멸 이력 · MTS-021
- 오류: 공통 + COMMON 해당 코드 (04 참조)

### MTS-023 · POST /api/v1/auth/signup

- 서비스/담당: MTS / MTS · P0 · v2 추가
- 목적: 회원가입
- 요청: loginId, password, name
- 응답: userId, status
- 성공 HTTP: 201
- 처리/요구사항 근거: 공개; 로그인 ID 중복 금지; MTS 투자자 프로비저닝 별도
- 오류: 공통 + AUTH 해당 코드 (04 참조)

### MTS-024 · POST /api/v1/auth/login

- 서비스/담당: MTS / MTS · P0 · v2 추가
- 목적: 로그인
- 요청: loginId, password
- 응답: userId, role, expiresAt
- 성공 HTTP: 200
- 처리/요구사항 근거: 공개; HttpOnly 세션 쿠키 발급; 직원 사전 등록
- 오류: 공통 + AUTH 해당 코드 (04 참조)

### MTS-025 · POST /api/v1/auth/logout

- 서비스/담당: MTS / MTS · P0 · v2 추가
- 목적: 로그아웃
- 요청: —
- 응답: —
- 성공 HTTP: 204
- 처리/요구사항 근거: 세션 폐기; 204
- 오류: 공통 + AUTH 해당 코드 (04 참조)

### MTS-026 · GET /api/v1/auth/me

- 서비스/담당: MTS / MTS · P0 · v2 추가
- 목적: 현재 사용자 조회
- 요청: —
- 응답: userId(문자열), role, status
- 성공 HTTP: 200
- 처리: MTS Bearer JWT의 subject로 현재 `mts.users`의 본인 계정을 조회한다. 활성 계정은 `role=INVESTOR`, `status=ACTIVE`를 반환한다.
- 오류: 401 AUTH-003(토큰 없음), AUTH-004(유효하지 않은 토큰·해당 사용자 없음), AUTH-005(만료 토큰), 403 AUTH-002(INACTIVE·SUSPENDED). [현재 인증 오류 코드](04_ERROR_CODE.md#현재-실행-중인-issuerbrokermts-인증-api)

### MTS-027 · POST /api/v1/accounts

- 서비스/담당: MTS / MTS · P1 · v2 추가
- 목적: 모의 증권계좌 개설
- 요청: 본문 `{"accountPin":"0123"}` 필수. 값은 ASCII 숫자 네 자리 문자열이다. `Idempotency-Key` 헤더와 MTS Bearer JWT가 필요하다.
- 응답: accountId, status, subscriptionEnabled, tradingEnabled, pinRegistered
- 성공 HTTP: 202. Location은 `/api/v1/accounts`.
- 처리: 신규 계좌는 비밀번호 등록·초기 예수금 0원 생성과 함께 커밋한다. 신규 상태는 PENDING이며 청약·거래 플래그는 false다. 기존 계좌가 있으면 그대로 반환한다. 폐쇄 계좌도 투자자당 한 계좌 제한에 포함한다. 이 요청으로 기존 계좌 비밀번호를 등록하거나 바꾸지 않는다.
- 로컬·시연 자동 활성화: Broker에서 Spring 프로필 `local` 또는 `demo`와 `BROKER_DEMO_ACCOUNT_ACTIVATION_ENABLED=true`를 함께 설정할 때만 동작한다. `prod` 또는 `production`이 함께 활성화되어 있으면 동작하지 않는다. 기본값은 꺼짐이다.
- 설정이 켜진 상태에서 최초 개설한 계좌에 요청 접수 시각부터 5초 뒤의 전환 예정 시각을 저장한다. 예정 시각이 지난 뒤 워커가 아직 PENDING인 계좌와 정지되지 않은 투자자를 같은 트랜잭션에서 ACTIVE로 바꾸고 청약·거래 플래그를 켠다. 정지·폐쇄 상태인 계좌와 정지 투자자는 제외한다. 재요청은 예정 시각을 다시 설정하지 않으며, 조회 시 `GET /api/v1/accounts`로 최신 상태를 확인한다.
- 기존 청약·주문 접수 및 체결·온체인 검증 조건, 계좌 초기 예수금, 보유 좌수 정책은 유지한다. 이 설정은 투자자 검증 기록이나 블록체인 주소 매핑을 만들지 않는다.
- 오류: 비밀번호 누락이나 잘못된 형식은 400 COMMON-001. 동일 멱등 키에 다른 본문은 409 COMMON-006.
- 프런트 전환: #210 화면의 본문 없는 개설 요청은 400을 받으므로 계좌 개설 화면에서 비밀번호를 수집하고 전달해야 한다.

### MTS-028 · POST /api/v1/accounts/{id}/pin-registrations

- 요청: 경로에 본인 계좌 UUID, 본문에 MTS-027과 동일한 `accountPin` 필수. `Idempotency-Key` 헤더와 MTS Bearer JWT가 필요하다.
- 성공 HTTP: 204, 본문 없음.
- 처리: PENDING 또는 ACTIVE 상태의 기존 본인 계좌에 한 번 등록한다. 계좌 ID·상태·예수금은 그대로 유지한다. 같은 멱등 키와 같은 본문은 같은 성공 응답을 반환한다.
- 오류: 400 COMMON-001(입력), 401(인증), 403 COMMON-003(허용되지 않은 계좌·투자자 상태), 404 COMMON-004(없거나 타인 계좌), 409 PIN-002(이미 등록됨) 또는 COMMON-006(같은 키에 다른 입력).

### MTS-029 · POST /api/v1/accounts/{id}/pin-verifications

- 요청: 경로에 본인 계좌 UUID, 본문에 MTS-027과 동일한 `accountPin` 필수. MTS Bearer JWT가 필요하다. 검증 요청마다 실패 횟수를 판정한다.
- 성공 HTTP: 204, 본문 없음. 별도의 승인 토큰은 발급하지 않는다.
- 처리: PENDING 또는 ACTIVE 본인 계좌의 비밀번호를 확인한다. 연속 다섯 번째 실패부터 15분간 429를 반환한다. 잠금 중에는 올바른 입력도 거절하고 잠금 시간을 연장하지 않는다. 잠금 만료 후 다시 시도할 수 있고 성공 시 실패 횟수를 초기화한다.
- 오류: 400 COMMON-001(입력), 401(인증), 403 COMMON-003(허용되지 않은 계좌·투자자 상태), 404 COMMON-004(없거나 타인 계좌), 409 PIN-001(미등록), 422 PIN-003(불일치), 429 PIN-004(잠금).
- 연동: 세 개설·등록·검증 요청은 Broker의 동일 경로에 `/api/v1/internal/mts` 접두사를 사용하며 MTS JWT 사용자 ID와 서버 간 인증을 전달한다. PIN과 검증용 데이터는 로그·응답에 포함하지 않는다. PIN 저장 해시와 멱등 입력 지문은 서로 다른 용도의 서버 키 기반 입력을 사용한다. 현재 Broker JWT 설정 키로부터 용도를 분리하여 계산하므로 기존 PIN의 지속 사용이 필요한 환경에서는 키 교체 전에 재등록 계획을 마련한다.
- 후속 업무: 매수·매도·청약은 최종 접수 요청 안에서 자산 예약 및 계좌 행 잠금 전에 Broker 비밀번호 검증을 재사용할 수 있다. 비밀번호 실패 횟수는 접수 트랜잭션과 독립적으로 저장한다. 이 검증 응답은 거래 승인 권한으로 재사용할 수 없다. 이번 변경에서 기존 주문·청약 계약의 PIN을 필수화하지 않는다.

## Blockchain (14개)

| ID | Method | 경로 | 기능 | 개발 담당 | 우선순위 |
|---|---|---|---|---|---|
| BC-001 | GET | /api/v1/internal/blockchain/network-status | Sepolia 체인 ID와 확정 블록, 운영 계정의 가스 상태를 검사합니다. | 공통 | P0 |
| BC-002 | POST | /api/v1/internal/blockchain/chain-registrations | Owner가 생성·설정한 종목을 검증하고 업무 종목에 연결합니다. | 팀원 1 | P1 |
| BC-003 | POST | /api/v1/internal/blockchain/identity-registrations | 검증된 투자자의 데모 주소를 Identity Registry에 등록합니다. | 팀원 1 | P1 |
| BC-004 | GET | /api/v1/internal/blockchain/eligibilities/{securityId}/{accountId} | 기준 블록에서 투자자 자격과 토큰 제한 상태를 조회합니다. | 팀원 1 | P1 |
| BC-005 | POST | /api/v1/internal/blockchain/issuance-operations | Owner 명세 승인 확인 후 정지 해제와 최초 발행을 실행합니다. | 팀원 2 | P1 |
| BC-006 | POST | /api/v1/internal/blockchain/transfer-approvals | 매도자 데모 키로 업무 컨트랙트에 필요한 한도를 위임합니다. | 팀원 3 | P1 |
| BC-007 | POST | /api/v1/internal/blockchain/transfer-operations | 검증된 체결 수량을 Operator가 업무 컨트랙트를 통해 이전합니다. | 팀원 3 | P1 |
| BC-008 | POST | /api/v1/internal/blockchain/pause-operations | 최종 잔고를 고정할 수 있도록 종목의 일반 이전을 정지합니다. | 팀원 2 | P1 |
| BC-009 | POST | /api/v1/internal/blockchain/redemption-operations | 승인된 종료 명세에 따라 종목의 남은 좌수를 전량 소각합니다. | 팀원 2 | P1 |
| BC-010 | GET | /api/v1/internal/blockchain/operations/{id} | 작업 단계와 서명·제출·영수증 확인의 시도별 결과를 조회합니다. | 공통 | P0 |
| BC-011 | GET | /api/v1/internal/blockchain/transaction-attempts/{txHash} | 트랜잭션 해시로 내부 업무 작업과 연결된 제출 시도를 찾습니다. | 공통 | P0 |
| BC-012 | GET | /api/v1/internal/blockchain/securities/{id}/ledger-snapshots | 동일 확정 블록의 온체인 수량과 계좌부 비교 자료를 조회합니다. | 공통 | P0 |
| BC-013 | POST | /api/v1/internal/blockchain/restriction-operations | 동결/해제 실행 | 팀원 1 | P1 |
| BC-014 | POST | /api/v1/internal/blockchain/trading-control-operations | 거래 정지/재개 실행 | 팀원 1 | P1 |

### BC-001 · GET /api/v1/internal/blockchain/network-status

- 서비스/담당: Blockchain / 공통 · P0 · v1
- 목적: Sepolia 체인 ID와 확정 블록, 운영 계정의 가스 상태를 검사합니다.
- 요청: —
- 응답: chainId, latestBlock, finalizedBlock, writeEnabled, operatorFeeStatus
- 성공 HTTP: 200
- 처리/요구사항 근거: Sepolia 11155111 검증, 불일치 시 쓰기 차단 · BC-00-01~03·06·10

- 오류: 공통 + BC 해당 코드 (04 참조)

### BC-002 · POST /api/v1/internal/blockchain/chain-registrations

- 서비스/담당: Blockchain / 팀원 1 · P1 · v1
- 목적: Owner가 생성·설정한 종목을 검증하고 업무 종목에 연결합니다.
- 요청: securityId, factorySalt, tokenAddress, contractAddresses, creationTxHash, setupTxHashes[]
- 응답(내부 Java): registrationId, operationId, phase, verifiedBlockHash?
- 성공: Broker 내부 Java 호출로 작업을 접수한다. 분리 배포 시 성공 HTTP는 202다.
- 처리/요구사항 근거: 정규 확정 블록에서 TREX Factory의 생성 이벤트와 salt, 컨트랙트 코드·ABI·버전·0 decimals·역할을 확인한다. 확인 기준 블록 해시와 배포 코드의 SHA-256을 저장하고 검증에 성공한 컨트랙트를 업무 종목에 연결한다. 확정 대기 및 검증 실패는 SEC-052로 조회한다. Owner 수동 배포 결과 수용 · BC-00-04·05
- 오류: 공통 + TOKEN/IDENTITY 해당 코드 (04 참조)

### BC-003 · POST /api/v1/internal/blockchain/identity-registrations

- 서비스/담당: Blockchain / 팀원 1 · P1 · v1
- 목적: 검증된 투자자의 데모 주소를 Identity Registry에 등록합니다.
- 요청: securityId, accountId, verificationRecordId
- 응답: operationId, status, txHash?
- 성공 HTTP: 202
- 처리/요구사항 근거: Operator Registry Agent, 클레임 확인 및 국가 코드 0. 개인정보는 업무 DB에 유지 · BC-01-04·35
- 오류: 공통 + TOKEN/IDENTITY 해당 코드 (04 참조)
- 구현: Broker 내부 Java `ChainControls.registerIdentity`. SEC-044의 작업을 재사용한다. 공식 TREX Factory의 IdFactory에서 데모 주소에 연결된 ONCHAINID를 조회하고, 등록 전에 신뢰된 발급자의 토픽 1 클레임과 빈 데이터·URI를 검증한다. 등록 후 확정 블록에서 등록 결과와 `isVerified`를 각각 확인한다.

### BC-004 · GET /api/v1/internal/blockchain/eligibilities/{securityId}/{accountId}

- 서비스/담당: Blockchain / 팀원 1 · P1 · v1
- 목적: 기준 블록에서 투자자 자격과 토큰 제한 상태를 조회합니다.
- 요청: 기준 blockHash?
- 응답: verified, addressFrozen, frozenQuantity, paused, blockHash
- 성공 HTTP: 200
- 처리/요구사항 근거: 지정 블록 기준 자격·잔고 제한 · BC-02-20
- 오류: 공통 + TOKEN/IDENTITY 해당 코드 (04 참조)
- 구현: Broker 내부 Java `ChainControls.eligibility`. `blockHash` 생략 시 최신 확정 블록을 사용한다. 모든 호출은 같은 정규 블록 해시를 사용하고 `frozenQuantity`는 JSON 문자열로 표현한다.

### BC-005 · POST /api/v1/internal/blockchain/issuance-operations

- 서비스/담당: Blockchain / 팀원 2 · P1 · v1
- 목적: Owner 명세 승인 확인 후 정지 해제와 최초 발행을 실행합니다.
- 요청: issuanceId, ownerApprovalTxHash
- 응답: operationId, status, phase
- 성공 HTTP: 202
- 처리/요구사항 근거: 저장된 정렬 명세 및 Owner 승인 대조 → unpauseForIssuance → issue → mint/batchMint · BC-01-12·16
- 오류: 공통 + ISSUE/REDEEM 해당 코드 (04 참조)

### BC-006 · POST /api/v1/internal/blockchain/transfer-approvals

- 서비스/담당: Blockchain / 팀원 3 · P1 · v1
- 목적: 매도자 데모 키로 업무 컨트랙트에 필요한 한도를 위임합니다.
- 요청: sellOrderId, requiredAllowance
- 응답: operationId, status, txHash?
- 성공 HTTP: 202
- 처리/요구사항 근거: 해당 투자자 데모 키로 approve. 충분하면 제출 생략 · BC-00-02·02-16
- Broker 내부 처리: 열린 주문 또는 부분체결 매도 주문에서 유효 좌수예약과 매도 계좌의 활성 주소 매핑을 조회합니다. 필요한 한도는 양수이며 매도 예약 좌수 이하여야 합니다. 한도가 부족하면 필요한 한도 전체를 승인 요청합니다. 성공이 확정되면 매도자 서명 주소와 체인을 확인하고 영수증의 확정 블록에서 한도를 조회합니다.
- 오류: 공통 + TRADE/BC 해당 코드 (04 참조)

### BC-007 · POST /api/v1/internal/blockchain/transfer-operations

- 서비스/담당: Blockchain / 팀원 3 · P1 · v1
- 목적: 검증된 체결 수량을 Operator가 업무 컨트랙트를 통해 이전합니다.
- 요청: tradeId
- 응답: operationId, status, workKey
- 성공 HTTP: 202
- 처리/요구사항 근거: 검증·예약된 체결에서 주소와 수량 도출 → Operator settle → transferFrom · BC-02-16·20·24
- Broker 내부 처리: 체결별로 기존 작업과 `workKey`를 재사용합니다. 전송 차례가 오면 서명 직전에 컨트랙트, 주소 매핑, 자격·거래 제한, 위임 한도를 재확인합니다. 같은 확정 거래의 `TradeSettled`와 `Transfer`를 체결 정보와 대조하며, 제출 결과가 불명확하면 기존 시도를 조회합니다.
- 공통 전송 연동: 새 작업은 유효한 예약과 활성 주소 매핑, 동일 검증 블록에서 검증된 종목 Token·Settlement 등록이 필요합니다. `BC-006`은 투자자 서명과 매도자 매핑 ID를, `BC-007`은 Operator 서명과 작업 등록 시 확인한 이전 정보를 공통 전송 작업에 전달합니다. `BC-004` 기반 서명 직전 조회가 연결되기 전에는 이전 거래의 서명을 대기하고, 재검증에서 조건이 바뀌면 작업을 보류합니다.
- 오류: 공통 + TRADE/BC 해당 코드 (04 참조)

### BC-008 · POST /api/v1/internal/blockchain/pause-operations

- 서비스/담당: Blockchain / 팀원 2 · P1 · v1
- 목적: 최종 잔고를 고정할 수 있도록 종목의 일반 이전을 정지합니다.
- 요청: closeoutId
- 응답: operationId, status
- 성공 HTTP: 202
- 처리/요구사항 근거: 종료 준비 검증, Operator pauseTransfers · BC-04-01
- 오류: 공통 + BC 해당 코드 (04 참조)

### BC-009 · POST /api/v1/internal/blockchain/redemption-operations

- 서비스/담당: Blockchain / 팀원 2 · P1 · v1
- 목적: 승인된 종료 명세에 따라 종목의 남은 좌수를 전량 소각합니다.
- 요청: closeoutId, ownerApprovalTxHash
- 응답: operationId, status, workKey
- 성공 HTTP: 202
- 처리/요구사항 근거: 기준 잔고·소각 명세·승인 대조 → redeem → burn/batchBurn · BC-04-02
- 오류: 공통 + BC 해당 코드 (04 참조)

### BC-010 · GET /api/v1/internal/blockchain/operations/{id}

- 서비스/담당: Blockchain / 공통 · P0 · v1
- 목적: 작업 단계와 서명·제출·영수증 확인의 시도별 결과를 조회합니다.
- 요청: —
- 응답: operationId, phase, chainStatus, attempts[], evidence?, failureCode?
- 성공 HTTP: 200
- 처리/요구사항 근거: 거래별 hash·receipt·블록·이벤트. 제출 전 거절·status=0·결과 불명 구분 · BC-00-07~09·03-04·11·28·10
- 오류: 공통 + BC 해당 코드 (04 참조)

### BC-011 · GET /api/v1/internal/blockchain/transaction-attempts/{txHash}

- 서비스/담당: Blockchain / 공통 · P0 · v1
- 목적: 트랜잭션 해시로 내부 업무 작업과 연결된 제출 시도를 찾습니다.
- 요청: —
- 응답: operationId, attemptId, nonce, signerAddress, submittedAt?, receiptStatus?, blockHash?
- 성공 HTTP: 200
- 처리/요구사항 근거: 관리 범위의 거래 역조회와 재처리 이력 · BC-03-48·54
- 오류: 공통 + BC 해당 코드 (04 참조)

### BC-012 · GET /api/v1/internal/blockchain/securities/{id}/ledger-snapshots

- 서비스/담당: Blockchain / 공통 · P0 · v1
- 목적: 동일 확정 블록의 온체인 수량과 계좌부 비교 자료를 조회합니다.
- 요청: blockHash, accountId?
- 응답: blockHash, balances[], totalSupply, cumulativeBurned, pendingDbDelta
- 성공 HTTP: 200
- 처리/요구사항 근거: 동일 정규 확정 블록·기관 범위로 대사 증빙 생성 · BC-03-24·15
- 오류: 공통 + BC 해당 코드 (04 참조)

### BC-013 · POST /api/v1/internal/blockchain/restriction-operations

- 서비스/담당: Blockchain / 팀원 1 · P1 · v2 추가
- 목적: 동결/해제 실행
- 요청: restrictionActionId
- 응답: operationId, status
- 성공 HTTP: 202
- 처리/요구사항 근거: 팀원1; ABI 확인 후 활성
- 오류: 공통 + TOKEN/IDENTITY 해당 코드 (04 참조)
- 구현: Broker 내부 Java `ChainControls.executeRestriction`. SEC-045가 저장한 작업을 재사용한다. 종목의 검증된 Token과 FinalRedemption에 연결된 TradingControls의 배포 코드 SHA-256 및 Operator·Token Agent 권한을 확인한다.

### BC-014 · POST /api/v1/internal/blockchain/trading-control-operations

- 서비스/담당: Blockchain / 팀원 1 · P1 · v2 추가
- 목적: 거래 정지/재개 실행
- 요청: controlActionId
- 응답: operationId, status
- 성공 HTTP: 202
- 처리/요구사항 근거: 팀원1; 종료용 pause와 구분
- 오류: 공통 + TOKEN/IDENTITY 해당 코드 (04 참조)
- 구현: Broker 내부 Java `ChainControls.executeTradingControl`. 보류 작업의 종목 상태와 실행 권한을 재검사한다. `TradingChanged` 이벤트와 토큰 상태가 확정된 후 재개된 종목의 주문을 허용한다. 종료용 FinalRedemption이 이전을 차단한 종목은 TradingControls에서 재개할 수 없다.

## Issuer↔Broker 우편함 (ADR-93)

상대 서버의 업무 상태를 바꾸거나 상대가 알려 줘야 하는 결과는 outbox·inbox 편지로 주고받는다. 보낼 때는 업무 저장과 편지 저장을 한 트랜잭션에 하고, ShedLock으로 한 서버의 전달기만 상대 내부 경로로 POST한다(Issuer `issuer-outbox-relay`, Broker `broker-company-decision-relay`). 전달은 "최소 한 번"이라 받는 쪽은 (보낸 서비스, eventId)로 중복을 거른다. 수신·발신 종류와 반영 조건은 아래 표와 "Broker 담당자용 계약"을 따른다.

- 기업 등록 조회는 Broker 서비스 토큰으로 Issuer의 `GET /api/v1/internal/broker/company-registrations`와 `GET /api/v1/internal/broker/company-registrations/{id}`를 호출한다. 목록은 companyId, name, status, updatedAt을 반환한다. 단건 응답은 businessNumber, documents, representativeName, managerName, managerPhone, requestedAt을 함께 반환한다. 세 칸과 requestedAt은 새 필드 추가 전에 등록된 기업에서는 null이고, requestedAt은 마지막 승인 요청(등록·CEO-039 재신청) 시각으로 승인·반려 후에도 유지된다. 이 값들은 이벤트(`COMPANY_REGISTRATION_REQUESTED`)에는 싣지 않는다. Broker는 모르는 필드를 무시한다(Spring Boot 기본 ObjectMapper).
- 서류 열람은 같은 서비스 토큰으로 `GET /api/v1/internal/broker/companies/{companyId}/documents/{documentId}/file`(INTERNAL-BROKER-COMPANY-DOCUMENT-FILE)과 `GET /api/v1/internal/broker/projects/{projectId}/documents/{documentId}/file`(INTERNAL-BROKER-PROJECT-DOCUMENT-FILE)을 호출한다. 응답은 저장된 파일 바이트이며 Content-Type은 저장된 형식(application/pdf·image/jpeg·image/png), Content-Disposition 파일명은 원본 파일명 없이 `{documentType}-v{version}.{확장자}`, Cache-Control은 no-store다. 저장소 키는 노출하지 않고 크기 상한은 업로드와 같은 10,485,760바이트다. 그 기업·사업 소속 서류가 아니거나 없으면 404 COMMON-004, 경로 값이 UUID가 아니면 400 COMMON-001, 토큰 없음·틀림 401, 저장소 일시 장애 503 COMMON-009, 저장소 설정·데이터 오류 500 COMMON-999다.
- 사업 심사와 발행 신청의 Issuer 원본 사업 조회는 Broker 서비스 토큰으로 `GET /api/v1/internal/broker/projects/{id}`를 호출한다. 응답은 projectId, companyId, name, summary, fundingPurpose, businessCost이며 금액은 원 단위 문자열이다.
- 직원 목록에 표시하는 사업명·기업명은 같은 서비스 토큰으로 `GET /api/v1/internal/broker/projects?ids=...`에서 한 번에 조회한다. 요청당 최대 100개 ID를 받으며 응답 `items`는 조회된 사업만 포함한다.
- Broker 수신은 `ISSUER_BROKER_SERVICE_TOKEN`으로 인증한다. 봉투와 payload, aggregateId 일치를 검사한 뒤 Inbox 기록과 업무 반영을 한 트랜잭션으로 처리한다. 응답은 200 `{eventId, outcome}`이다. 반영된 요청은 APPLIED, 같은 eventId는 DUPLICATE, 현재 업무 상태와 일치하지 않는 요청은 IGNORED다. 잘못된 입력이나 아직 지원하지 않는 종류는 400이며 Inbox에 기록하지 않는다. 반영 실패 시 Inbox 기록도 롤백한다.
- Issuer 전달기가 전송할 다른 이벤트가 대기 중인 환경에서는 해당 종류의 Broker 수신까지 준비한 뒤 전달기를 켠다.
- 계약 거절·취소 전달기를 켜기 전에 Broker 수신·발신 코드와 REJECTED·CANCELLED 상태 제약 마이그레이션을 배포한다.
- Broker 발신은 `BROKER_OUTBOX_RELAY_ENABLED=true`일 때 실행한다. `BROKER_ISSUER_SERVICE_TOKEN`과 `ISSUER_API_URL`을 사용한다. 연결·읽기 제한은 `BROKER_ISSUER_CONNECT_TIMEOUT_MS`(3000), `BROKER_ISSUER_READ_TIMEOUT_MS`(5000)로 설정한다. 전달기는 5초 간격, 최대 20개·10회 시도, 초기 대기 5초(최대 10분)로 처리한다.

| 방향 | 내부 경로 | Bearer 토큰 |
|---|---|---|
| Issuer → Broker | `POST {BROKER_API_URL}/api/v1/internal/issuer/events` | `ISSUER_BROKER_SERVICE_TOKEN` |
| Broker → Issuer | `POST {ISSUER_API_URL}/api/v1/internal/broker/events` | `BROKER_ISSUER_SERVICE_TOKEN` |

- 두 토큰은 각각 32자 이상 보이는 ASCII(0x21~0x7E)이고 서로 달라야 한다. Issuer는 받는 토큰이 이 조건을 어기면 수신 경로를 모두 401로 거절한다.
- 봉투(JSON): `eventId`(UUID, 보낸 쪽 outbox 행 ID), `eventType`, `aggregateId`(같은 aggregate 안에서만 순서 보장), `occurredAt`(ISO 8601 UTC, outbox 생성 시각), `payload`(객체).

| eventType | 방향 | aggregateId | payload | 보내는 때 |
|---|---|---|---|---|
| `COMPANY_REGISTRATION_REQUESTED` | Issuer → Broker | companyId | companyId, name, businessNumber, requestedAt(status_changed_at) | CEO-030 등록, CEO-039 재신청 |
| `PROJECT_REVIEW_REQUESTED` | Issuer → Broker | projectId | reviewId, projectId, companyId, documents[{documentId, documentType, version, objectRef, checksum}] | CEO-006. Broker는 Issuer의 reviewId로 RECEIVED 심사와 증빙 참조를 저장한다. |
| `PROJECT_REVIEW_SUPPLEMENTED` | Issuer → Broker | projectId | PROJECT_REVIEW_REQUESTED와 같은 모양 | CEO-032. 회사·사업·심사 ID가 일치하고 상태가 SUPPLEMENT_REQUIRED이면 이전 접수보다 새 이벤트를 반영해 같은 심사를 RECEIVED로 되돌린다. |
| `ISSUANCE_APPLICATION_SUBMITTED` | Issuer → Broker | projectId | applicationId, reviewId, projectId, companyId, desiredQuantity(1~2^256−1 좌), desiredUnitPrice(1~19자리 원), desiredOpensAt, desiredClosesAt, desiredMinSuccessRateBps, applicationReason. 수량과 단가는 정수 문자열 | CEO-009. Broker는 Issuer의 applicationId를 사용하고 같은 기업·사업의 승인 심사인지 검증한다. 새 필드 네 개를 모두 포함한 이벤트 또는 네 개를 모두 생략한 기존 이벤트를 받는다. 일부 누락이나 JSON null은 400이다. 재전송 시 Issuer Outbox 행 ID인 eventId를 유지한다. |
| `CONTRACT_ACCEPTED` (#159, 구현됨) | `broker.investment_contracts` | contractId | 승인된 현재 발행 신청의 최신 계약이 PROPOSED이며 ID·version이 같을 때 ACCEPTED와 동의 이력을 기록한다. 조건이 다르면 IGNORED다. |
| `CONTRACT_REJECTED` | Issuer → Broker | projectId | contractId, projectId, version(정수), rejectedBy(거절한 Issuer 사용자 ID, bigint 문자열), rejectedAt, reason?(없으면 null) | CEO-040 |
| `PERFORMANCE_REPORT_SUBMITTED` | Issuer → Broker | projectId | reportId, projectId, companyId, securityId, periodStart, periodEnd(YYYY-MM-DD), summary, submittedAt, documents[{documentId, documentType, version, objectRef, checksum}] | CEO-021 |
| `PAYOUT_REQUESTED` | Issuer → Broker | projectId | payoutRequestId, roundId, projectId, expectedVersion(정수), requestedBy(발행 기업 ID) | CEO-024 |
| `COMPANY_REGISTRATION_DECIDED` | Broker → Issuer | companyId | companyId, decision(APPROVED·REJECTED), reason(REJECTED면 필수), decidedAt, requestedAt(받은 요청의 값 그대로) | 기업 승인·반려(SEC-002) |
| `PROJECT_REVIEW_STATUS_CHANGED` | Broker → Issuer | projectId | reviewId, projectId, sequence(양의 정수, 같은 reviewId 안에서 Broker가 1부터 1씩 올림), status(UNDER_REVIEW·SUPPLEMENT_REQUIRED·APPROVED·REJECTED), reason?, changedAt | 심사 상태 변경(SEC-005·006 등) |
| `PROJECT_OFFERING_LINKED` | Broker → Issuer | projectId | projectId, offeringId, linkedAt | Broker가 사업에 공모를 만들었을 때 |
| `PROJECT_SECURITY_ISSUED` | Broker → Issuer | projectId | projectId, securityId, issuedAt | 종목의 최초 발행이 완료됐을 때 |
| `ISSUANCE_APPLICATION_DECIDED` | Broker → Issuer | projectId | applicationId, projectId, decision(APPROVED·REJECTED·CANCELLED), reason(REJECTED·CANCELLED면 필수, CANCELLED는 CONTRACT_REJECTED), decidedAt | SEC-009 발행 신청 승인·반려, CEO-040 계약 거절 반영에 따른 취소. Issuer는 현재 신청 ID와 일치하는 결과만 반영한다. |

- 편지에는 원본 파일명·업로더 등 시스템이 만드는 값은 싣지 않는다. 요약문(summary)은 기업이 작성한 사업 보고 내용이라 그대로 전달하며, 화면에서 개인정보 입력 금지를 안내한다(ADR-65의 개인정보 금지는 체인 기록 규칙). 사업자등록번호는 기업 식별자라 넣는다. objectRef는 저장소 키(`project-documents/{uuid}.{pdf|jpg|png}`)다.
- 보내기(Issuer 전달기): 보낼 종류(위 Issuer → Broker 8종)의 PENDING 행 중 next_attempt_at이 지났고 같은 aggregate에 앞선 PENDING이 없는 행만 저장 순서(`delivery_order`, 자동 증가 번호)로 최대 20통씩 보낸다. 생성 시각이 같거나 UUID 순서가 달라도 저장 순서를 따른다. 한 번 실행은 `ISSUER_OUTBOX_RELAY_BATCH_TIME_LIMIT`(기본 2분)을 넘기면 남은 편지를 보내지 않고 다음 주기로 미룬다(시도 횟수도 그대로). 전달기의 조회·결과 기록 트랜잭션은 `ISSUER_OUTBOX_RELAY_DB_TIMEOUT`(기본 5초)으로 lock_timeout·statement_timeout을 건다. 결과 기록이 시간 초과로 실패하면 그 실행은 끝나고 행은 PENDING 그대로라 다음 주기에 같은 eventId로 다시 보낸다. 시간 설정은 모두 0보다 커야 하고, `ISSUER_OUTBOX_RELAY_LOCK_AT_MOST`(기본 5분) > 배치 상한 + Broker 연결·읽기 타임아웃 + DB 대기 상한 × 2(조회 1 + 결과 기록 1) + `ISSUER_OUTBOX_RELAY_LOCK_MARGIN`(기본 30초)이 아니면 앱이 뜨지 않는다. 주기는 `ISSUER_OUTBOX_RELAY_POLL_DELAY`(기본 5초), 첫 재시도 대기는 `ISSUER_OUTBOX_RELAY_INITIAL_BACKOFF`(기본 5초)다. 2xx는 DELIVERED. 5xx·429·연결 실패·시간 초과는 재시도(5초부터 두 배씩, 상한 `ISSUER_OUTBOX_RELAY_MAX_BACKOFF` 기본 10분), 10회째도 실패하면 FAILED. 그 밖의 응답(400·401·403·404·3xx 등)은 바로 FAILED이고 401·403은 error 로그를 남긴다. 실패 코드는 `HTTP_<상태>` 또는 `IO_<원인 예외 클래스>`이며 토큰·편지 내용·응답 원문은 남기지 않는다. 보내는 토큰이 없거나 쓸 수 없으면 보내지 않고 시도 횟수도 쓰지 않는다. 결과 기록은 행마다 짧은 별도 트랜잭션이다. 전달기는 기본으로 꺼져 있고 `ISSUER_OUTBOX_RELAY_ENABLED=true`일 때만 주기 실행한다(꺼져 있으면 시작 때 info 로그 한 줄). Broker 수신 경로가 생기기 전에 켜면 편지가 401·403으로 FAILED가 된다.
- 처음 켤 때(일회성): 전달기를 처음 켜기 전에, 이 기능 배포 전에 등록되어 `COMPANY_REGISTRATION_REQUESTED` 편지가 없는 PENDING 기업에 편지를 보완한다. 기업 ID 기준으로 이미 편지가 있으면 넣지 않아 여러 번 실행해도 중복이 없다. 앱 계정(issuer_user)으로 실행한다.
  ```text
  INSERT INTO issuer.integration_outboxes (event_type, aggregate_id, payload)
  SELECT 'COMPANY_REGISTRATION_REQUESTED', c.id::text,
         jsonb_build_object('companyId', c.id::text, 'name', c.name, 'businessNumber', c.business_number,
                            'requestedAt', to_char(c.status_changed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'))
  FROM issuer.companies c
  WHERE c.status = 'PENDING'
    AND NOT EXISTS (SELECT 1 FROM issuer.integration_outboxes o
                    WHERE o.event_type = 'COMPANY_REGISTRATION_REQUESTED' AND o.aggregate_id = c.id::text);
  ```
- 받기(Issuer): 응답 200 `{eventId, outcome}`. outcome은 APPLIED(반영), IGNORED(기록했지만 지금 상태와 맞지 않아 반영 안 함, warn 로그), DUPLICATE(이미 처리). 봉투·payload 형식 오류, aggregateId와 payload ID 불일치, 모르는 eventType은 400 COMMON-001이고 inbox에 남지 않는다. 토큰 없음·틀림은 401 AUTH-003. 처리 중 DB 오류는 500 COMMON-999이고 inbox도 롤백되어 다시 보내면 처리된다. 형식 검사 → inbox INSERT(ON CONFLICT DO NOTHING, 0행이면 DUPLICATE) → 반영이 한 트랜잭션이다.
- 반영 규칙: `COMPANY_REGISTRATION_DECIDED`는 기업 행을 잠그고 status=PENDING이며 requestedAt이 status_changed_at과 같을 때만 status·review_reason(승인이면 NULL)·status_changed_at을 바꾼다. status_changed_at은 재신청(CEO-039)과 결정 반영 모두 잠근 행에서 GREATEST(지금, 이전 값 + 1마이크로초)로 기록해 늘 늘어난다. 시계가 멈추거나 뒤로 가도 옛 요청의 requestedAt이 새 요청 시각과 같아지지 않는다. `PROJECT_REVIEW_STATUS_CHANGED`는 사업 행을 잠그고 reviewId가 current_review_id이고 sequence가 current_review_sequence보다 크며 상태 전이가 허용될 때만 status와 current_review_sequence를 바꾼다([03_STATUS_CODE](03_STATUS_CODE.md)). 같은 sequence를 다시 보내거나(eventId가 달라도) 보완 제출 뒤 늦게 온 옛 결과는 IGNORED다. sequence는 long 범위의 JSON 정수 토큰만 받고, 없거나 0 이하이거나 소수(1.5, 1.0)·숫자 문자열("1")·지수 표기(1e0)·long 초과면 400이다. CEO-006으로 심사 ID가 바뀌면 current_review_sequence는 0으로 돌아간다. reason은 저장하지 않는다(심사 의견은 CEO-007 조회). `PROJECT_OFFERING_LINKED`·`PROJECT_SECURITY_ISSUED`는 사업 행을 잠그고 offering_id·security_id가 비어 있으면 저장하고 APPLIED, 같은 값이면 바꾸지 않고 APPLIED, 이미 다른 값이 있으면 바꾸지 않고 IGNORED(warn 로그, inbox에는 기록)다. 없는 사업이면 IGNORED다. 두 통보는 순서와 무관하게 각 값을 독립 저장한다. 저장한 값은 CEO-004·005의 offeringId·securityId로 보이고 CEO-021의 종목 발행 확인에 쓴다. `ISSUANCE_APPLICATION_DECIDED`는 사업 행을 잠그고 applicationId가 issuance_application_id와 같을 때만 반영한다. REJECTED·CANCELLED면 issuance_application_id를 NULL로 바꿔 CEO-009 재신청을 열고 APPLIED, APPROVED면 바꿀 값 없이 APPLIED다. 지금 신청 ID와 다르거나 비어 있거나 없는 사업이면 IGNORED(warn 로그, inbox에는 기록)다. REJECTED·CANCELLED인데 reason이 없거나 공백, decision이 APPROVED·REJECTED·CANCELLED가 아니면 400이고 inbox에 남지 않는다. reason은 저장하지 않는다.

## Broker 담당자용 계약

Issuer 쪽은 구현을 마쳤고 Broker가 맞춰야 할 부분이다. 형식이 다르면 Issuer는 500(조회 응답 계약 오류) 또는 400(받은 편지 형식 오류)으로 거절한다.

### ① Broker 내부 조회 API (구현됨)

모두 `GET`, Bearer `ISSUER_BROKER_SERVICE_TOKEN`, 기존 테이블 읽기만 한다. 확인 순서는 서비스 토큰(401) → 경로 UUID 표준 형식(400 COMMON-001) → 프로젝트 일치(X-Issuer-Project-Id가 리소스의 사업과 다르면 404 COMMON-004, 헤더가 없으면 400) → 쿼리(page·size·from·to 등, 400 COMMON-001)다. 없는 리소스는 404 COMMON-004다. 사업 확인 경로(`.../project`)는 헤더를 받지 않는다. 금액·수량은 정수 문자열, 시각은 ISO 8601 UTC다.

| 출처 | 경로 (`/api/v1/internal/issuer` 아래) | 요청 | 응답 | 쓰는 Issuer API |
|---|---|---|---|---|
| #128 | `/offerings/{id}/project`, `/securities/{id}/project` | — | {projectId} | CEO-012~020·023·025 사업 확인 |
| #128 | `/offerings/{id}/allocation-results` | 헤더 | {status, allocatedTotal, validPaidQuantity, failureReason?} | CEO-014 |
| #128 | `/securities/{id}/issuance-results` | 헤더 | {issuanceStatus, issuedQuantity, reconciledAt?} | CEO-015 |
| #128 | `/securities/{id}/funding-settlements` | 헤더 | {raisedAmount, feeAmount, payableAmount, paidAmount, status} | CEO-016 |
| #128 | `/securities/{id}/overview`, `/securities/{id}/rights-summary` | 헤더, asOf? | {securityId, lifecycleStatus, outstandingQuantity, holderCount, confirmedAt?} | CEO-017·018 |
| #128 | `/securities/{id}/rights-events` | 헤더, from?·to?·eventType?·page·size | {items[{eventType, aggregateQuantity, recordedAt}], page, size, totalCount} | CEO-019 |
| #128 | `/securities/{id}/trading-summary` | 헤더, from?·to?·eventType? | {tradeCount, tradedQuantity, confirmedQuantity} | CEO-020 |
| #128 | `/securities/{id}/closeout` | 헤더 | {status, outstandingQuantity, extinguishedQuantity, reconciledAt?} | CEO-025 |
| #145 | `/projects/{id}/reviews` | 헤더, page·size | {items[{reviewId, status, reason?, decidedAt?}], page, size, totalCount} | CEO-007 |
| #145 | `/projects/{id}/valuations` | 헤더, page·size | {items[{valuationId, estimatedValue, status, summary}], page, size, totalCount} | CEO-008 |
| #145 | `/offerings/{id}/subscription-summary` | 헤더 | {offeringId, status, unitPrice, targetQuantity, opensAt?, closesAt?, subscribedQuantity, enrollmentCount} | CEO-012 |
| #145 | `/securities/{id}/distributions` | 헤더, page·size | {items[{roundId, status, recordAt, totalPayableAmount, paidAmount, version, payoutRequestId?}], page, size, totalCount}. version은 #171에서 추가 | CEO-023 |
| #171 | `/contracts/{id}/project` | — | {projectId}. 계약 → 발행 신청 → 심사의 external_project_id | CEO-011 사업 확인 |
| #171 | `/distributions/{id}/project` | — | {projectId}. 회차 → 종목 → 공모 → 발행 신청 → 심사 | CEO-024 사업 확인 |
| #171 | `/distributions/{id}` | 헤더 | {roundId, status, version(정수)} | CEO-024 보내기 전 확인 |
| #171 | `/projects/{id}/contracts` | 헤더 | {contractId, version(정수), terms(문자열 또는 null), status, acceptedAt?}. 그 사업의 현재 계약 하나(아래 기준), 없으면 404 | CEO-010, CEO-011·040 보내기 전 확인 |
| #171 | `/offerings/{id}/subscription-trends` | 헤더 | {opensAt?, items[{bucketAt, cumulativeQuantity, cumulativeAmount}]}. 위 CEO-013 칸 규칙(공모 시작일부터 끝난 날까지 하루씩 앞으로만 쌓아 고유 투자자(investor_id) 5명이 되는 날 칸을 닫음, 5명 미만 끝 구간은 비공개, 공개한 칸은 불변, 전체 5명 미만이면 빈 목록, 누적은 공모 시작일부터)을 Broker가 적용한다. 투자자 ID는 고유 투자자를 세는 데만 쓰고 내보내지 않는다. 공모 일정이 없으면 opensAt null·빈 목록 | CEO-013 |
| #171 | `/projects/{id}/performance-reports` | 헤더, page·size | {items[{reportId, reviewStatus, reason?}], page, size, totalCount}. submitted_at 내림차순, 같으면 id 오름차순 | CEO-022 |

- 현재 계약: 사업의 가장 최근 발행 신청(`issuance_applications.created_at` 내림차순, 같으면 id) 하나에 속한 계약 중 가장 높은 version(같으면 id 오름차순)이다. version은 신청별로 0부터라 사업 전체에서 비교하지 않는다. 최근 신청에 계약이 없으면 404다(옛 신청의 계약을 주지 않는다). `/contracts/{id}/project`는 계약의 사업만 돌려주며 이 기준과 무관하다.
- terms: SEC-010에서 `broker.investment_contracts.terms`에 선택 본문을 저장한다. 조회는 저장된 본문을 반환하며 등록된 본문이 없으면 null이다. 내부 참조 키(terms_ref)는 내보내지 않는다.

### ② Broker가 받을 편지 (Issuer → Broker, `POST /api/v1/internal/issuer/events`)

괄호 안 "구현됨"은 Broker 수신이 있는 것, "아직"은 Broker가 아직 400으로 거절하는 것이다. 봉투와 전달 규칙은 위 우편함 절과 같다. Broker는 (보낸 서비스, eventId)로 중복을 거르고, 형식 검사 → inbox 기록 → 반영을 한 트랜잭션에 한다. 심사(reviewId)·발행 신청(applicationId)·실적 보고서(reportId)·지급 요청(payoutRequestId) ID는 Issuer가 발급하며 Broker는 **같은 값을 자기 행의 ID로 그대로 저장**한다(새로 만들지 않는다). 계약(contractId)·분배 회차(roundId)·공모·종목 ID는 Broker가 발급하고 Issuer는 받은 값을 참조만 한다. 그래야 Issuer 화면과 Broker 조회가 같은 ID로 이어진다.

| eventType | Broker 저장 위치 | 그대로 쓰는 ID | 반영 규칙 |
|---|---|---|---|
| `COMPANY_REGISTRATION_REQUESTED` (#167, 구현됨) | 기업 승인 대기 | companyId | 결과는 `COMPANY_REGISTRATION_DECIDED`로 requestedAt을 그대로 돌려준다 |
| `PROJECT_REVIEW_REQUESTED` (#167, 구현됨) | `broker.project_reviews`·`review_document_refs` | reviewId → project_reviews.id, projectId → external_project_id | 결과는 `PROJECT_REVIEW_STATUS_CHANGED`로 같은 reviewId·1부터 1씩 오르는 sequence와 함께 보낸다 |
| `PROJECT_REVIEW_SUPPLEMENTED` (#167, 구현됨) | 같은 심사의 증빙 추가 | reviewId | 지금 심사가 보완 요청 상태일 때만 반영 |
| `ISSUANCE_APPLICATION_SUBMITTED` (#171) | `broker.issuance_applications` | applicationId → id, reviewId → review_id | desiredQuantity·desiredUnitPrice는 정수 문자열이다. 희망 조건은 수신 값으로 기록하며 기존 이벤트에서 생략되면 null이다. 같은 기업·사업의 승인된 심사인지 검증하며, 같은 applicationId나 이미 진행 중이거나 승인된 신청이 있으면 무시한다. |
| `CONTRACT_ACCEPTED` (#171, 아직) | `broker.investment_contracts` | contractId | 그 계약이 PROPOSED이고 version이 같을 때만 ACCEPTED·accepted_at=acceptedAt·accepted_by=acceptedBy. 다르면 기록만 하고 무시. projectId는 aggregateId와 같은 값이다 |
| `CONTRACT_REJECTED` (#159, 구현됨) | `broker.investment_contracts`·`broker.issuance_applications` | contractId | 동의와 같은 조건에서 계약 REJECTED와 거절 이력을 기록하고, 신청을 CANCELLED로 변경하며, `ISSUANCE_APPLICATION_DECIDED`(CANCELLED, reason `CONTRACT_REJECTED`)를 같은 트랜잭션에 저장한다. 동일 신청 행 잠금으로 먼저 반영된 결정이 확정되며 늦게 온 결정은 IGNORED다. |
| `PERFORMANCE_REPORT_SUBMITTED` (#161, 구현됨) | `broker.performance_reports`·`report_document_refs` | reportId → id, projectId → external_project_id, documentId → external_document_id | 최초 발행과 계좌부 반영을 완료한 종목이 해당 기업·사업의 종목인지 검증한다. review_status=SUBMITTED, submitted_at=submittedAt. 기존 reportId 또는 사업·종목 관계가 맞지 않으면 IGNORED다. |
| `PAYOUT_REQUESTED` (#162, 구현됨) | `broker.payout_requests` | payoutRequestId → id, roundId → round_id, requestedBy(발행 기업 ID) → requested_by | 회차를 잠그고 사업·발행 기업, CONFIRMED, expectedVersion을 검증한다. 조건이 맞고 해당 회차에 기존 요청이 없으면 REQUESTED로 접수한다. 불일치 또는 기존 요청이 있으면 IGNORED, 같은 eventId 재전송은 DUPLICATE다. CEO-023에는 Broker에 접수된 요청 ID가 보인다. |

- 계약 이벤트는 aggregateId와 payload의 projectId가 일치해야 한다. version은 0 이상 int 범위의 JSON 정수, acceptedBy·rejectedBy는 양의 bigint 문자열, acceptedAt·rejectedAt은 ISO 8601 UTC다. 거절 사유는 선택이며 500자 이하로 받은 값을 저장한다.

### ③ Broker가 보낼 편지 (Broker → Issuer, `POST /api/v1/internal/broker/events`)

괄호 안 "구현됨"은 Broker가 이미 보내는 것, "아직"은 Broker 발신이 없는 것이다. Bearer `BROKER_ISSUER_SERVICE_TOKEN`. 응답 200 `{eventId, outcome}`(APPLIED·IGNORED·DUPLICATE). 형식 오류·aggregateId와 payload의 ID 불일치는 400이고 Issuer inbox에 남지 않으니 고쳐서 다시 보낸다. aggregateId는 표의 ID다.

| eventType | aggregateId | payload | Issuer 반영 규칙 |
|---|---|---|---|
| `COMPANY_REGISTRATION_DECIDED` (#167, 구현됨) | companyId | companyId, decision(APPROVED·REJECTED), reason(REJECTED면 필수), decidedAt, requestedAt | 기업이 PENDING이고 requestedAt이 같을 때만 반영 |
| `PROJECT_REVIEW_STATUS_CHANGED` (#167, 구현됨) | projectId | reviewId, projectId, sequence(JSON 정수, 1부터), status(UNDER_REVIEW·SUPPLEMENT_REQUIRED·APPROVED·REJECTED), reason?, changedAt | 지금 심사이고 sequence가 더 크며 허용된 전이일 때만 반영 |
| `PROJECT_OFFERING_LINKED` (#160) | projectId | projectId, offeringId, linkedAt | SEC-011 공모 생성 시 Broker가 발신한다. offering_id가 비어 있으면 저장(APPLIED), 같은 값이면 APPLIED, 다른 값이 있으면 IGNORED |
| `PROJECT_SECURITY_ISSUED` (#161, 구현됨) | projectId | projectId, securityId, issuedAt | 최초 발행 계좌부 대사 성공과 같은 트랜잭션에 Broker가 통보를 저장한다. Issuer는 security_id를 연결한 뒤 CEO-021 실적 제출을 허용한다. 두 연결 통보는 순서와 무관하게 각 값을 독립 저장한다. |
| `ISSUANCE_APPLICATION_DECIDED` (#171, CANCELLED Broker 연동 #159) | projectId | applicationId, projectId, decision(APPROVED·REJECTED·CANCELLED), reason(REJECTED·CANCELLED면 필수), decidedAt | 사업 행을 잠그고 applicationId가 지금 신청 ID와 같을 때만 반영. REJECTED·CANCELLED면 신청 ID를 비워 새 applicationId로 재신청을 연다(APPLIED), APPROVED면 그대로 APPLIED. 다른 신청 ID·없는 사업은 IGNORED. CANCELLED는 Broker가 `CONTRACT_REJECTED`를 반영(계약 REJECTED + 신청 CANCELLED)한 트랜잭션에서만 보낸다 |

- Broker 사업 심사 요청 수신은 기존 우편함 경로에서 봉투와 payload를 검사하고 Inbox 기록과 심사·증빙 저장을 한 트랜잭션에서 처리한다. 같은 eventId는 DUPLICATE, 저장된 reviewId가 다른 eventId로 오면 IGNORED다. 같은 편지에 중복된 documentId가 있으면 400이며 Inbox에 남기지 않는다.
- Broker는 `PROJECT_REVIEW_SUPPLEMENTED`를 받을 때 현재 상태가 `SUPPLEMENT_REQUIRED`이고 편지 시각이 마지막 접수 시각보다 늦은지 확인한다. 유효한 편지는 새 증빙 참조를 추가하고 `RECEIVED`로 전환한다. 기존 증빙 참조와 상태 변경 순번은 유지한다.

## 서비스 간 전달 계약 (HTTP 수량 집계 외 내부 업무 명령)

| 원천 → 수신 | 전달 필드 | 반영 조건 |
|---|---|---|
| MTS → Broker 투자자 프로비저닝 | eventId, mtsUserId | investor 1회 생성; 중복 event 무시 |
| Issuer → Broker 기업/심사/발행 신청 | eventId, companyId/projectId, documentIds 및 버전·checksum, 신청 ID, 희망 수량/가격 | 원본은 issuer. 기업 승인 요청·심사 요청·보완은 위 우편함 표를 따르며 심사 ID는 Issuer가 만든다 |
| Broker → Issuer 심사/계약/공모 상태 | eventId, sourceId, status, reason, version | 이전 버전 무시, 원본 상태 유지 |
| Issuer → Broker 계약 동의·실적·지급 요청 | eventId, contractId/version 또는 reportId/documentRefs/period/ summary 또는 roundId/expectedVersion/발행 기업 ID | 동의 버전 및 소속 검증 |
| MTS → Broker 청약·주문·취소 | actorId, accountId, 업무 요청 DTO, idempotencyKey | Broker에서 잔고/권한/상태 재검증 |
| Broker → MTS/Issuer 조회 | actorId, resourceId, query | 본인/소속 범위 필터; 공개 주소 매핑 제거 |
| Blockchain → Broker | operationId, workKey, txHash, blockHash, decoded evidence | finalized 및 이벤트 확인 후 원장 반영 |
| 이 표는 논리 명령/이벤트 계약이며 HTTP 경로·브로커 기술 선택은 미확정. 서비스 분리 시 내부 API 및 인증을 구체화한다. |  |  |
