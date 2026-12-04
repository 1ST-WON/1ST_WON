# 증권사 웹 ↔ 팀 API 명세(v9) 차이 목록

> 2026-12-03: 최신 v2 명세(SEC-001~060, 상태·오류 코드 문서)로 호출 계층(`src/shared/api/`)을 맞췄다. 봉투 없는 응답, problem+json 오류, 접두사 `/api/v1`(`/broker` 제거, 인증만 `/broker/auth/*`), POST 멱등 키 필수. 아래 API 번호(API-xxx)와 화면별 표는 v9 기준이라 아직 v2 번호로 갱신하지 않았다. 화면별 요구사항 ID와 v2 API ID 대응은 [화면_API_번호_대응표.md](화면_API_번호_대응표.md)에 정리했다(두 번호 체계는 접두사만 같은 별개다).

> 2026-12-03: 최신 v2 명세에 거래 개시(SEC-023, `supportReference`)가 다시 있어, 거래지원 승인 폐기(v9) 결정을 되돌려 직원이 거래 개시를 누르도록 했다. 시연 데이터의 기존 거래 종목만 이미 개시된 상태로 시작한다. 거래 제한·해제는 사유와 expectedVersion을 보낸다(SEC-046·047). 주소별 동결(SEC-045)은 ABI 확인 전이라 화면만 두고 쓰기를 막았다.

## 상태값 변환기와 오류 코드 현황 (2026-12-03, 03·04 문서 기준)

백엔드 상태값(03_STATUS_CODE)을 웹 상태로 바꾸는 변환기는 각 기능 폴더의 `api-status.ts`에 있다. 모르는 값은 조용히 넘기지 않고 `UnknownStatusError`를 던진다.

| 변환기 | 명세 상태 | 웹과 다른 점 |
|---|---|---|
| companies | COMPANY | |
| applications | PROJECT_REVIEW | 웹의 "승인 대기"는 UNDER_REVIEW + 가치평가 결과로 구분 |
| issuance-requests | ISSUANCE_APPLICATION | |
| contracts | INVESTMENT_CONTRACT | 버전 목록으로 웹 상태를 계산 |
| offerings | OFFERING | 공개 단계와 증권신고 상태 두 가지로 변환. 웹의 정정 요구·수리는 명세에 없음, 취소는 웹에 없음 |
| allocation-mgmt | ALLOCATION_RUN | 웹의 "계산 완료(확정 전)"는 명세에 없음, 실패는 웹에 없음 |
| payment-refund | PAYMENT_RECONCILIATION_RUN | 웹 상태는 환불액을 함께 봐야 정해짐(`prStatusOf`) |
| registrations | ELECTRONIC_REGISTRATION | |
| token-issuance | INITIAL_ISSUANCE | 웹의 "발행 확정"은 명세에 없는 웹 전용 단계 |
| payout | FUNDING_PAYOUT | 웹의 "지급 준비"는 웹 전용, 실패는 웹에 없음 |
| listing-support | SECURITY.trading_status · lifecycle_status | 종료 시작 즉시 CLOSED이므로 생애주기와 함께 판단 |
| order-management | TRADE_ORDER | ROUTING·OPEN은 "접수"로 묶음 |
| trade-settlement | EXECUTION · CASH_SETTLEMENT · chain/ledger status | |
| distribution | DISTRIBUTION_ROUND · LINE · PERFORMANCE_REPORT · PAYOUT_REQUEST · DISTRIBUTION_PAYMENT | 보류(ON_HOLD)를 보여 줄 화면 필요 |
| business-closure | CLOSEOUT | 소각 실패(FAILED)는 "불일치"로 표시 |
| ledger-issues | RECONCILIATION_CASE | 조사 중·재처리 대기는 "확인 완료", 보류는 "미처리" |

**2026-12-03 추가한 변환기**: `subscriptions/api-status.ts`(SUBSCRIPTION, SUBSCRIPTION_PAYMENT), `chain-admin/api-status.ts`(CONTRACT_REGISTRATION, INVESTOR_VERIFICATION, IDENTITY_REGISTRATION, CHAIN_OPERATION, CHAIN_ATTEMPT). 토큰·체인 상태는 웹 이름이 명세와 같아 값 검증용이다(모르는 값은 `UnknownStatusError`). 청약 건은 웹에 건별 상태가 없어 명세 이름 그대로 두고 문구만 붙였다. 청약 납입은 웹의 환불 상태(NONE·COMPLETED)로 줄여 보이며, FAILED(납입 실패)와 환불 진행 중 표시는 연동 전에 화면에 추가해야 한다. 이 변환기들은 아직 화면이 읽지 않는다(백엔드 응답을 받을 때 쓴다).
**변환기가 없는 상태**: CHAIN_OPERATION_STEP, CHAIN_EVENT 등 화면이 아직 없는 상태.

**오류 코드**: 04 문서의 코드는 `src/shared/api/errors.ts`에 문구와 함께 있다. 발행·사업 종료·거래지원 저장소는 이 코드를 쓴다. 나머지 저장소의 `APP-`, `OFR-`, `ORD-`, `DST-` 같은 코드는 임시 저장소 안에서만 쓰는 값이고 일부 임시 API 라우트가 이 값으로 HTTP 상태를 정한다. 백엔드에 연결하면 저장소가 API 호출로 바뀌고 백엔드의 04 코드가 오므로, 그때 라우트와 함께 정리한다.

> 2026-12-03: "토큰·체인" 메뉴를 추가했다. 종목 생성(SEC-042), Owner 배포 결과 등록(043)·조회(052), 투자자 신원 등록(044)·조회(053), 투자자 검증(048), 지갑 매핑(049), 체인 작업·시도 이력(BC-010·011)이다. 모두 임시 저장소로 동작한다. 투자자 검증 거절은 발행 수신자 적격성에 반영된다. 발행 명세 확정은 이제 선행 조건을 확인한다. 업무 종목, 확인된(VERIFIED) 컨트랙트 등록, 수신 투자자 전원의 지갑 매핑(IDENTITY-001)과 종목 신원 등록(IDENTITY-002)이 없으면 막힌다(`chain-admin/store.ts`의 `assertIssuanceReady`, 발행 서버 액션이 호출). 연동 후에는 서버가 같은 검사를 해야 한다.

기준 문서: `1ST_WON_API_SPEC_v9.pdf`, `1ST_WON_ERD_FINAL_v9.pdf` (v2/v3 기준으로 쓴 내용은 아래 "v9 반영"에서 갱신했다)
대상: 증권사 웹(현업 포털). 이 포털은 `/api/v1/broker/...`를 호출하는 쪽이다.

원칙: 팀이 합의한 명세를 우선한다. 명세에 없거나 모호해서 화면을 만들 수 없는 부분은 [증권사 웹 API_명세_보완제안.md](증권사%20웹%20API_명세_보완제안.md)에 따로 정리했다.

> 이 문서는 API 이름·경로·역할을 기준으로 정리했다. 요청/응답 필드 단위의 차이는 백엔드 API가 만들어질 때 화면별로 다시 확인한다.

## v9 반영 결과

| 변경 | 결정 | 코드 반영 |
|---|---|---|
| 거래지원 승인 폐기(API-061). 발행 확정·대사 후 자동 거래 가능(057) | 자동 거래 승인으로 한다 | 완료. 신청·심사·승인·개시 단계와 종목정보 수정을 없앴다. 직원은 거래 제한·해제만 한다. 상태: 거래 불가 / 거래 중 / 거래 제한 / 거래 종료 |
| 이익 분배는 사업당 1회(`round_no=1`) | 사업당 1회로 제한한다 | 완료. "제N회 결산"을 없앴다. 실적 재제출은 같은 분배의 새 버전으로만 처리하고, 분배 확정은 사업당 한 번만 된다 |
| 주문·체결·시장정보는 시스템 내부(Mock KDX)에서 생성(071/072/150) | 외부 수신 route 불필요 | 연동 때 임시 route 삭제 |
| 체결 목록 API-158, 주문 목록 필드 보강(070), 체결 상세 필드(075), 시장정보(151) | 반영 대기 | 연결은 백엔드 구현 후. 시장정보(151)는 거래지원·종목 화면에 추가 필요 |
| 상태값 전이표(기업 등록·사업 심사·발행 신청·계약·공모·증권·거래·분배) | 연동 때 변환 | 계약(DRAFT→OFFERED→CONCLUDED)·분배(DRAFT→CONFIRMED→PAYMENT_PENDING→PAID)는 우리 상태명과 다르다. 화면 상태명은 유지하고 연동 계층에서 변환한다 |

## 0. 확정된 연동 방식

| 항목 | 결정 |
|---|---|
| 호출 경로 | 브라우저 → 포털 Next 서버 → 백엔드 (Next 서버가 대신 전달) |
| 인증 | 로그인(API-113)으로 받은 토큰을 서버가 쿠키에 보관하고, 백엔드 호출 때 `Authorization: Bearer` 헤더로 붙임. 만료 시간(`expiresAt`)을 쿠키 만료에 사용, 만료 시 로그인 화면. 백엔드 주소가 없으면 데모 로그인 유지 |
| 백엔드 상태 | 아직 개발 전 → 지금은 임시 저장소(시드 데이터)로 동작 |

### 구현 현황

| 항목 | 위치 | 상태 |
|---|---|---|
| 호출 공통 모듈 | `src/shared/api/` (`client.ts`, `config.ts`, `errors.ts`, `convert.ts`) | 완료 |
| 로그인·로그아웃(API-113/114) | `src/shared/api/auth.ts`, `server/routes/auth/*` | 완료 |
| 화면별 전환 스위치 | `src/shared/api/source.ts` (`usesBackend("companies")`) | 완료 (스위치만. 화면 연결은 응답 필드 정의 후) |

화면별 연결은 명세에 응답 필드가 정의돼 있어야 할 수 있다. API-120/121 등은 `items[]`, `company` 같은 이름만 있어서 지금은 연결할 수 없다(보완제안 3절에 요청함).

백엔드 연동 모드는 환경 변수 `BACKEND_API_URL`(예: `http://localhost:8082`)을 설정하면 켜진다. 기능별로 켜려면 `BACKEND_FEATURES=companies,applications`처럼 적고, `*`는 전부 켠다. 설정하지 않으면 지금처럼 임시 저장소와 데모 로그인(admin / 1234)으로 동작한다. `.env*`는 git에서 제외되어 있으므로 팀원마다 `.env`에 직접 적는다.

## 1. 분류 기준

- **그대로**: 화면 구조와 흐름이 명세와 같다. 저장소 호출을 API 호출로 바꾸면 된다.
- **바꿈**: 흐름·값 형식이 명세와 달라 화면이나 로직을 고쳐야 한다.
- **새로**: 명세에 있는데 화면이 없다.
- **정리**: 명세에 없는 임시 구현이다. 연동 후 삭제한다.

## 2. 공통 차이

| 항목 | 명세 | 현재 구현 | 분류 |
|---|---|---|---|
| 성공 응답 | (v2 명세) 봉투 없이 본문 그대로 | 값 그대로 반환 | 그대로 (호출 모듈 반영 완료) |
| 오류 응답 | (v2 명세) `application/problem+json` + `code` | RFC 9457(`problem()`) | 그대로 (호출 모듈이 ApiError로 변환, 코드별 문구는 `errors.ts`) |
| 인증 | 서비스별 로그인(API-113 broker 로그인, 114 로그아웃) | 데모 쿠키 | 바꿈 (중요도 하이나 다른 API 호출의 전제) |
| ID | bigint를 문자열로 | `APP-2611-0001` 같은 업무 코드 | 바꿈 (표시용 코드와 내부 ID 분리 필요) |
| 비율 | 0~1 | bp(40% = 4000) | 바꿈 (변환 계층) |
| 금액 | 원 정수 | 원 정수 문자열 | 그대로 |
| 페이지 | page=0 시작, size=20 | page=1 시작 | 바꿈 (변환 계층) |
| 시각 | 서버가 부여 | 저장소가 `new Date()` | 그대로(서버 값 사용) |

## 3. 화면별 차이

### 3-1. 기업·심사·발행 신청

| 화면 | 명세 API | 분류 | 차이 |
|---|---|---|---|
| 기업 등록 승인 `/companies` | 목록 API-120, 상세 121, 승인·반려 003, 상태 조회 002 | 그대로 | OCR 확정은 API-127(`ocr-reviews`)로 별도. 현재 OCR 값 표시 방식과 맞는지 연동 때 확인 |
| 사업 심사 `/applications` | 목록 013, 상세 014, 평가 요청 015, 평가 확정 016, 승인·반려 017 | 그대로 | 가치평가 회차(`round_no`), 실패 처리, 승인 사유가 명세 구조와 같은 방향 |
| 보완 요청 | 요청 130, 재제출 검토 133 | 바꿈 | 현재 제출 버전을 우리가 받는 `POST /applications/{id}/supplements`는 명세에 없다. 재제출은 사장님 웹이 API-132로 올리고, 포털은 133으로 조회만 한다 |
| 발행 신청 `/issuance-requests` | 목록 020, 상세 021, 접수·보류 022 | 그대로 | 신청 생성은 사장님 웹(API-019). 현재 `POST /applications/{id}/issuance-requests`는 정리 대상 |
| 투자계약 `/contracts` | 계약안 작성 023, 체결 확인 026 | 바꿈 | 동의는 사장님 웹이 API-025로 보낸다. 현재 `POST /contracts/{id}/consents`는 정리. 계약 버전 ID 기준으로 조회 |

### 3-2. 발행·공모

| 화면 | 명세 API | 분류 | 차이 |
|---|---|---|---|
| 발행·공모 조건 `/products` | 증권·공모 생성 028, 조건 확정 029 | 그대로 | 사업:증권:공모 1:1 구조는 같다 |
| 증권신고 `/filings` | 신고 요청 031, 결과 수신 032 | 그대로 | |
| 공모상품 공개 `/offerings` | 공개 정보 확정 033, 청약 개시 034 | 그대로 | 투자설명서 확인 이력은 MTS가 API-037로 올린다. 현재 `POST /products/{id}/prospectus-confirmations`는 정리 |
| 전자등록 `/registrations` | 요청 050, 결과 수신 051 | 그대로 | |
| 토큰 발행 `/token-issuance` | 발행 요청 053, 상세 054. 내부 057(최초 계좌부 반영) | 바꿈 | 현재 "수신자 적격성 변경 API"는 명세에 없다. 명세는 원장 전송 사전검증(preflight)과 계좌 상태 변경(API-139)으로 다룬다 |

### 3-3. 청약·자금

| 화면 | 명세 API | 분류 | 차이 |
|---|---|---|---|
| 청약 현황·마감 `/subscriptions` | 목록 042, 마감 044 | 그대로 | 청약 신청은 MTS(API-039). 현재 `POST /products/{id}/subscriptions`는 정리 |
| 배정 `/allocations` | 모집 판정·배정 확정 045 | 그대로 | |
| 납입·환불 `/payment-refunds` | 정산·환불 요청 047, 결과 048, 발행 명세 확정 049 | 바꿈 | 발행 명세는 현재 계산값으로만 표시한다. 명세는 `issue_manifests`를 확정하는 별도 단계(049)이고 납입자별 `issue_items`가 생긴다 |
| 조달금 지급 `/payouts` | 지급 058, 상세 059, 정산서 생성 136 | 새로 | 정산서 생성(136) 화면이 없다 |

### 3-4. 거래·정산

| 화면 | 명세 API | 분류 | 차이 |
|---|---|---|---|
| 거래지원·종목 `/listings` | 제한·해제 062, 시장정보 151. 승인(061)은 폐기, 자동 전환은 057(내부) | 반영 완료 | 자동 거래 승인으로 변경함. 시장정보(151)는 "시장정보" 탭으로 추가함(체결 이력으로 계산, 5초 갱신) |
| 주문·체결 `/orders` | 조회 070, 체결 목록 158, 상세 075. 내부 071/072(Mock KDX) | 바꿈 | 주문·체결은 MTS와 KDX가 만든다. 현재 `POST /orders`, `/orders/{id}/fills`, `/trades`는 정리. 예약(`reservations`)은 명세가 테이블로 저장하고 현재는 주문·체결에서 계산한다 |
| 거래대금·수수료 결제 `/trade-payments` | 체결 상세 075. 내부 080~083 | 바꿈 | 결제 단계(준비→권리이전→확정)는 대부분 내부 API가 진행한다. 포털이 직접 누르는 단계는 백엔드와 확정 필요 |
| 권리이전·거래 대사 `/rights-transfers` | 대사 실행 084, 결과 085 | 그대로 | 대사 결과 구조는 연동 때 필드 확인 |

### 3-5. 권리·사업관리

| 화면 | 명세 API | 분류 | 차이 |
|---|---|---|---|
| 발행증권·권리자 `/securities` | 권리자 076, 권리 변동 이력 077 | 그대로 | 현재 `GET /products/{id}/securities-summary`는 정리 |
| 사업 실적·분배금 산정 `/performances` | 단일 분배 등록 090, 실적 목록 095, 상세 096, 확정·반려 097, 권리자·분배금 확정 099 | 바꿈 (단일 분배는 반영, 순서는 남음) | 사업당 1회 분배는 반영했다. 명세는 **증권사가 분배를 먼저 등록(090) → 기업이 그 분배에 실적 제출(092~094) → 증권사 확정(097) → 기준일 권리자·분배금 확정(099)** 순서다. 현재는 실적 확정 후 분배를 만든다. 실적 제출은 사장님 웹이 한다. 현재 `POST /products/{id}/performance-reports`는 정리 |
| 분배금 지급 `/distribution-payouts` | 정산 상세 100, 지급 요청 102(사장님 웹), 계좌별 지급 103 | 바꿈 | 명세의 지급 요청은 재원 금액이 아니라 `fundingConfirmed=true`. 현재 `payout-requests` 수신 route는 정리 |
| 이익분배 정산 내역 `/distribution-settlements` | 정산 상세 100 | 그대로 | 현재 `GET /products/{id}/distribution-settlements`는 정리 |
| 사업 종료·권리 소멸 `/closures` | 대기 진입 105, 현황 106, 소멸 요청 107. 내부 110 | 그대로 | |

### 3-6. 원장

| 화면 | 명세 API | 분류 | 차이 |
|---|---|---|---|
| 원장 실패·불일치·재처리 `/ledger-issues` | 거래 해시 조회 086, 미종결·실패·불일치 작업 087, 수동 재처리 088, 예외 자금 보정 089 | 바꿈 | 현재는 결제 보류 건 중심이다. 명세는 원장 작업(operations) 기준이고, 재처리(088: 기존 키·nonce·커밋 확인 후 미완료 단계만)와 자금 보정(089)을 나눈다 |

## 4. 새로 만들 것

| 항목 | API | 비고 |
|---|---|---|
| 종목 시장정보(현재가·등락·거래량) | 151 (상) | 완료. 거래지원·종목 화면의 "시장정보" 탭, 5초 갱신. 연동 때 체결 계산을 API 응답으로 교체 |
| 가격 변동 차트, 호가 | 152, 154 (하) | 우선순위 낮음 |
| 조달금 정산서 생성 | 136 | 조달금 지급 화면에 버튼 추가 |
| 계좌 상태 변경(제한·해제·해지) | 139 | 현재의 적격성 변경을 대체 |
| 운영 장애·자동 복구 현황 | 146 | 요구사항정의서에 있는지 확인 후 결정 |
| 양식 등록·교체 | 122 | 요구사항정의서에 있는지 확인 후 결정 |

## 5. 정리할 임시 route (연동 후 삭제)

`src/app/api/v1/` 아래, 명세에 없는 수신용 route이다.

- `orders`, `orders/[id]`, `orders/[id]/fills`, `trades`
- `contracts/[id]/consents`
- `products/[id]/prospectus-confirmations`
- `products/[id]/subscriptions`, `products/[id]/subscriptions/[investorId]`
- `products/[id]/performance-reports`
- `products/[id]/distribution-settlements`
- `products/[id]/securities-summary`
- `distributions/[roundId]/payout-requests`
- `applications/[id]/supplements`
- `applications/[id]/issuance-requests`
- `accounts/[accountNo]/eligibility`
- `products/[id]` (명세에 대응 없음)

## 6. 추천 작업 순서

1. 호출 공통 모듈(주소·토큰 헤더·응답 형식·오류·만료 처리). 백엔드 없이 가능.
2. 로그인·로그아웃(API-113/114). 환경 변수가 없으면 데모 로그인 유지.
3. 화면별 전환 스위치(백엔드 호출 ↔ 임시 저장소).
4. 백엔드가 만들어지는 순서대로 "그대로" 화면부터 전환.
5. "바꿈" 화면은 해당 API가 나온 뒤 수정. 분배 회차 순서(3-5)가 가장 크다.
6. 마지막에 시드 데이터와 5번 임시 route 삭제.


## 7. 백엔드 팀에 확인할 것

- 결제 단계(3-4)에서 포털이 직접 실행하는 단계와 내부 자동 단계의 경계
- 발행 명세 확정(049)과 납입·환불(047/048)의 순서
- 분배 회차 등록(090)의 입력(회차번호, 기간, 기준시각) 확정
- 내부 ID(bigint)와 화면 표시용 코드(예: 신청번호)를 어떻게 구분해서 줄지
- 로그인(API-113)은 중요도 "하"인데, 다른 API 시험 전에 먼저 구현되는지. 늦어지면 개발용 고정 토큰으로 먼저 연결할지

> 2026-12-03: 비동기 처리(202 접수 → 상태 조회) 표시를 넣었다. 공용 `shared/ui/AsyncNotice`가 처리 중·실패(failureCode)·보류를 안내한다. 발행은 ISSUING("접수됨, 블록 확정 대기"), FAILED(BC-004~008 코드와 문구), ON_HOLD를 보여 주고, 증빙 확인에서 대사가 어긋나면 오류를 던지지 않고 FAILED(BC-008)로 둔다(`TokenIssuance.failure`). 사업 종료는 PROCESSING("소각 접수, 대사 대기")과 MISMATCH(BC-008, 불일치 항목)를 보여 준다. Owner 승인 등록 완료 메시지도 "접수" 기준으로 바꿨다. 개발 환경에서만 발행 처리 중 화면에 "시연용: 체인 처리 실패로 만들기" 버튼이 보인다. 소각 FAILED 상태와 자동 새로고침(폴링)은 팀 결정·연동 후 정한다.

> 2026-12-03 발행 재처리 확인(03·04·02 명세): 발행·체인 작업의 FAILED는 "실행되지 않았거나 실패가 확정(BC-004 revert)된 경우"만이다. 결과 불명(BC-005)·대사 불일치(BC-008)·체인 성공 뒤 DB 반영 실패(BC-007)는 ON_HOLD이고, 새로 발행하지 않고 "기존 작업(같은 해시·작업 키·nonce)을 조회한 뒤 재개"한다(체인 성공 후 DB 실패는 DB 반영만 재처리). 재처리 API는 발행 전용이 없고 SEC-038(`POST /reconciliation-cases/{id}/retries`, reason 필수, 202)뿐이며 장부 불일치·미확정 처리 사례용이다. 그래서 대사 불일치는 FAILED가 아니라 ON_HOLD(BC-008)로 두도록 고쳤다. **명세에 없는 것**: FAILED 발행을 다시 시도하는 절차(새 작업을 만드는지, ISSUE-004 "이미 발행된 종목"과의 관계). 팀에 확인이 필요하고, 정해지기 전에는 재시도 버튼을 만들지 않는다.

> 2026-12-03 로그인 대조(02 명세): 02 문서에는 인증 설계가 둘 있다. (1) **현재 구현된 JWT**: `POST /api/v1/broker/auth/login` → `accessToken`, `expiresAt`, 보호 API는 `Authorization: Bearer`, 로그아웃 204(클라이언트가 토큰 폐기). 웹은 이쪽에 맞춰져 있다(`shared/api/auth.ts`, `AUTH_PATHS`, 토큰을 서버가 쿠키에 보관). (2) **v2 세션 설계 제안(SEC-039~041)**: `POST /api/v1/auth/login` → `userId`, `role`, `expiresAt`(토큰 없음), 백엔드가 HttpOnly·Secure·SameSite=Lax 세션 쿠키를 발급, 유휴 30분(정책 확정 필요), 상태 변경 요청 CSRF 검증(AUTH-004), 로그인 시 세션 회전, `GET /auth/me`. 02는 이 설계를 "설계 제안"이라 하고 JWT 구현은 유지된다고 적어 둔다. 결정은 팀 몫이다. 세션 방식으로 바뀌면 웹이 고칠 곳: ① `AUTH_PATHS` 경로, ② 로그인 응답에서 토큰 대신 백엔드의 `Set-Cookie`를 브라우저로 전달, ③ 백엔드 호출에 쿠키와 CSRF 토큰 전달(`Authorization` 헤더 제거), ④ 현재 사용자를 `/auth/me`로 조회(지금은 고정값), ⑤ 만료는 쿠키가 아니라 401 응답으로 판단. 오류 코드는 04의 표가 둘이다: 현재 구현은 AUTH-001 로그인 실패(401)·002 비활성(403)·005 만료(401), v2는 AUTH-002 로그인 실패(401)·003 비활성(403)·004 CSRF(403)·005 시도 제한(429). 웹은 v2 표 기준이고, 로그인 실패는 HTTP 상태로만 가려서 두 표 모두에서 같은 문구를 보인다(비활성과 실패를 구분해 알려 주지 않는 것도 04의 "계정 존재 여부 비노출"과 맞다). 세션 만료 코드는 JWT에서 AUTH-005(401), v2에서 COMMON-002(401)다. 이 대조로 `products/actions.ts`의 세션 만료 코드가 v2에서 "로그인 ID 중복"인 AUTH-001로 되어 있던 것을 COMMON-002로 고쳤다.
