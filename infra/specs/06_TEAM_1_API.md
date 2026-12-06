# 팀원 1 · 종목 생성과 자격 관리

첨부 v2의 API 및 업무 분담에 #92 전송 정책을 반영했다. 인증 부분의 세션 API는 설계안이다. 기존 Issuer·Broker·MTS JWT 구현은 이번 Flyway 적용 이후에도 유지된다.

로컬 테스트 시 [현재 구현된 인증 경로와 JWT 응답](02_API_SPEC.md#현재-구현된-인증-api)을 사용한다. 아래 인증 목록은 v2 설계 경로다.

## 서명과 재처리

팀원 3이 사용하는 종목 컨트랙트·주소 매핑·자격 내부 조회 계약은 [이슈 1 팀 간 연동 합의](06_TEAM_3_API.md#이슈-1-팀-간-연동-합의)를 참조한다.

Owner 1명당 Operator 1명이며 Broker 업무 서명에는 단일 Operator 계정을 사용한다. Owner 승인은 사람이 서명하고 매도 위임 승인에는 해당 투자자의 데모 계정을 사용한다.

팀원 2의 공통 전송 모듈은 업무 요청을 먼저 저장한다. 같은 서명 주소의 이전 제출 상태와 nonce 반영 여부를 확인하고 거래 초안을 만들 때 RPC의 `pending` nonce를 조회한다. 서명 완료 후 계산한 tx hash를 시도에 저장하고 커밋한 뒤 RPC에 전송한다. 다른 종목이나 업무도 같은 서명 주소를 사용하면 동일한 순서를 따른다.

팀원 3은 제출 결과가 불명확하면 기존 tx hash·nonce·업무 작업 키로 같은 시도를 조회한다. 영수증·예상 이벤트·확정 블록을 검증한 뒤 대사한다. 체인 성공 뒤 DB 반영이 실패하면 DB 반영만 재처리한다. 이 동작은 후속 백엔드 구현의 검수 기준이다.

팀원 1 백엔드 연동 개발 명세 v2

## Broker 공모·거래 개시 구현 기준 (#95)

- SEC-011의 `title`은 직원이 요청에 입력하는 공개용 공모 제목이다. Broker 발행 신청에는 제목이 없고 Issuer의 사업명은 별도 서비스가 소유한다. 기존 `broker.offerings.title`을 사용한다. 승인 신청의 최신 계약이 동의 상태일 때 공모를 `DRAFT`로 생성하며 신청당 진행 중인 공모는 한 건으로 제한한다.
- SEC-013은 `FILING_APPROVED`, 효력이 발생한 승인 신고 기록, 공개용 투자설명서 참조 및 모집 마감 전 조건을 확인한 뒤 `PUBLISHED`로 전환한다. 모집 개시 상태인 `OPEN`으로의 전이는 별도 업무다.
- SEC-023은 확정 발행·대사와 종목 상태를 확인한 뒤, 종목 ID와 `supportReference`를 Broker에 등록된 모의 승인과 대조한다. 팀 ERD에는 거래지원 승인 테이블이 없으므로 Broker 서버 설정을 승인 원천으로 사용한다. 설정이 비어 있으면 `503 COMMON-009`, 해당 종목의 승인 참조가 없거나 다르면 `422 COMMON-007`을 반환한다. 승인 확인에 성공하면 기존 종목 행에서 거래 상태·버전·개시 시각을 갱신한다.
- SEC-011·013·023의 멱등 기록과 업무 상태 변경은 한 DB 트랜잭션에 저장한다. SEC-014는 접수 시각과 청약 ID 순서로 조회한다.

로컬 모의 검수에서는 Broker를 시작하기 전에 `.env`의 `BROKER_TRADING_SUPPORT_APPROVALS`에 발행·대사가 완료된 테스트 종목 ID와 승인 참조를 등록한다. 아래 UUID는 예시이며 실제 테스트 종목 ID로 바꾼다. Broker는 시작할 때 이 설정을 읽는다.

```dotenv
BROKER_TRADING_SUPPORT_APPROVALS='{"95000000-0000-4000-8000-000000000023":"DEMO-APPROVAL-01"}'
```

## 구현 순서 및 입력/출력

1. 공통 network-status, RPC, Operator/데모 signer 설정. Chain ID 11155111 확인; Owner 키 서버 금지.
2. Broker 업무 종목 생성 → Owner 수동 TREX 배포/초기설정 → chain-registrations 검증. factory salt, token 및 관련 주소, setup hash로 코드·ABI·0 decimals·역할·확정 블록 검증. 실제 배포 함수는 ABI 확인.
3. 계좌/검증 기록/데모 주소 조회 → Identity 및 Claim 등록 → isVerified 및 제한 상태 조회. 신원 등록 성공과 자격 충족을 분리.
4. 거래 제한 및 재개는 실제 진입점/권한 확인 전 쓰기 차단. 종료용 pause는 팀원2가 호출.
5. 팀원2·3에 securityId→컨트랙트, accountId→주소/자격 조회 인터페이스 제공. DB 쓰기: CONTRACT_REGISTRATION, CONTRACT_ROLE_BINDING, IDENTITY_REGISTRATION, CLAIM_REGISTRATION, TOKEN_RESTRICTION_ACTION, TRADING_CONTROL_ACTION, 공통 작업. Broker의 업무 상태는 도메인 서비스로 변경. 검수: 정상/잘못된 chainId·역할·코드·미등록 투자자·동결·정지·중복 등록. 키 로그 노출 금지.

## v2 설계 공통 계약

- 모든 경로는 /api/v1 포함, 서비스별 호스트 구분. Blockchain은 broker 내부 Java 인터페이스이며 분리 배포 시에만 내부 HTTP로 노출. JSON camelCase, UUID/ID·좌수·원 화·주소·해시는 문자열(세 서비스의 사용자 ID는 bigint의 문자열 표현), 시각 ISO 8601 UTC, boolean/페이지 정수는 JSON 원시 타입. ?는 선택/미산출 nullable, []는 배열. 목록 GET은 page(0 이상), size(1~100)와 items,page,size,totalCount. 단건 GET은 path ID만 사용하며 원본의 status? 등은 목록 필터로 제한.
- Broker 직원 인증은 [현재 인증 계약과 #174 전환 설계](02_API_SPEC.md#broker-토큰-갱신-전환-174)를 따른다. 보호 API는 Bearer Access Token을 사용한다. 서버 간 내부 호출은 서비스 인증과 호출자 권한을 사용한다.
- 업무 상태 변경 POST는 Idempotency-Key 필요. 동일 주체·route·key·본문은 기존 결과 반환; 변경 본문 409. 업무 고유 제약 별도. 202는 요청이 접수되어 저장됐음을 나타낸다. 업무 완료 여부는 응답의 업무 상태로 확인한다. 개별 응답의 후속 조회와 헤더 예외는 [정식 API 명세](02_API_SPEC.md#broker-60개)를 따른다. 신규 리소스 201, GET/동기 명령 200, logout 204. 공통 실패 400/401/403/404/409/422/429/500/503(상세는 [오류 코드](04_ERROR_CODE.md)). 비동기 실패는 failureCode. 업무 상태는 03_STATUS_CODE.md.
- 서버는 수량·가격·상태·계좌 소유권을 재검증; 본문에서 임의 주소/키/역할을 받지 않는다. 원화는 PostgreSQL, 좌수 권리는 Sepolia(11155111), Owner 수동 배포·승인, Operator 업무 실행. Owner 개인키 서버 전달 금지. 투자자 데모 키는 서버 보안 설정으로 제한하고 고객 지갑 UI 없음. OCR/실제 거래소 매칭 엔진 제외.
- 개별 API 성공 코드는 제안이며 비동기 처리 여부가 실제 구현과 다르면 문서와 함께 변경. 공통 오류 외 업무 오류는 도메인 코드 적용. 목록 필드는 items 요소 기준. 배열 객체 세부 DTO 및 실제 ABI 검증은 착수 전 확인.

공통 의존 인터페이스

| ID | Method | 경로 | 기능 | 개발 담당 | 우선순위 |
|---|---|---|---|---|---|
| BC-001 | GET | /api/v1/internal/blockchain/network-status | Sepolia 체인 ID와 확정 블록, 운영 계정의 가스 상태를 검사합니다. | 공통 | P0 |
| BC-010 | GET | /api/v1/internal/blockchain/operations/{id} | 작업 단계와 서명·제출·영수증 확인의 시도별 결과를 조회합니다. | 공통 | P0 |
| BC-011 | GET | /api/v1/internal/blockchain/transaction-attempts/{txHash} | 트랜잭션 해시로 내부 업무 작업과 연결된 제출 시도를 찾습니다. | 공통 | P0 |
| BC-012 | GET | /api/v1/internal/blockchain/securities/{id}/ledger-snapshots | 동일 확정 블록의 온체인 수량과 계좌부 비교 자료를 조회합니다. | 공통 | P0 |

담당 및 서비스 연동 API

| ID | Method | 경로 | 기능 | 개발 담당 | 우선순위 |
|---|---|---|---|---|---|
| SEC-011 | POST | /api/v1/offerings | 발행 수량·가격·청약 한도·일정을 포함한 공모 조건을 확정합니다. | Broker | P1 |
| SEC-013 | POST | /api/v1/offerings/{id}/publications | 공모 개시 요건을 확인해 투자자에게 상품을 공개합니다. | Broker | P1 |
| SEC-014 | GET | /api/v1/offerings/{id}/subscriptions | 공모에 접수된 청약과 유효 여부를 확인합니다. | Broker | P1 |
| SEC-023 | POST | /api/v1/securities/{id}/trading-activations | 모의 거래 지원을 확인하고 종목의 주문 접수를 개시합니다. | Broker + 팀원 1 | P1 |
| MTS-001 | GET | /api/v1/accounts | 로그인한 투자자에게 연결된 모의 증권계좌를 조회합니다. | MTS | P1 |
| MTS-005 | POST | /api/v1/offerings/{id}/disclosure-acknowledgments | 투자설명서 확인을 기록하고 청약 자격을 점검합니다. | MTS | P1 |
| MTS-013 | POST | /api/v1/order-validations | 주문 전에 가용 잔고·주문 가능 좌수·예상 수수료를 확인합니다. | MTS | P1 |
| BC-002 | POST | /api/v1/internal/blockchain/chain-registrations | Owner가 생성·설정한 종목을 검증하고 업무 종목에 연결합니다. | 팀원 1 | P1 |
| BC-003 | POST | /api/v1/internal/blockchain/identity-registrations | 검증된 투자자의 데모 주소를 Identity Registry에 등록합니다. | 팀원 1 | P1 |
| BC-004 | GET | /api/v1/internal/blockchain/eligibilities/{securityId}/{accountId} | 기준 블록에서 투자자 자격과 토큰 제한 상태를 조회합니다. | 팀원 1 | P1 |
| MTS-027 | POST | /api/v1/accounts | 모의 증권계좌 개설 | MTS | P1 |
| SEC-042 | POST | /api/v1/securities | 업무 종목 생성 | Broker + 팀원 1 | P1 |
| SEC-043 | POST | /api/v1/securities/{id}/chain-registrations | Owner 배포 결과 등록 | Broker + 팀원 1 | P1 |

| ID | Method | 경로 | 기능 | 개발 담당 | 우선순위 |
|---|---|---|---|---|---|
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
| BC-013 | POST | /api/v1/internal/blockchain/restriction-operations | 동결/해제 실행 | 팀원 1 | P1 |
| BC-014 | POST | /api/v1/internal/blockchain/trading-control-operations | 거래 정지/재개 실행 | 팀원 1 | P1 |

### SEC-011 · POST /api/v1/offerings

- 서비스/담당: Broker / Broker · P1 · v1
- 목적: 발행 수량·가격·청약 한도·일정을 포함한 공모 조건을 확정합니다.
- 요청: applicationId, title, targetQuantity, unitPrice, subscriptionLimit, marginRateBps, opensAt, closesAt
- 응답: offeringId, status, version
- 성공 HTTP: 201
- 처리/요구사항 근거: 공모 조건 확정, 시연 100% 증거금 · SEC-011
- 시연 공모는 `targetQuantity="10000"`, `unitPrice="10000"`, `subscriptionLimit="3000"`으로 설정한다. 목표 모집금액은 목표 좌수 × 단가인 1억 원이다. 개인 청약한도 30%는 이 공모의 설정값이다. 청약 접수 시 저장된 한도를 기준으로 투자자별 유효 청약의 누적 합계를 검증한다.
- 오류: 공통 + TOKEN/IDENTITY 해당 코드 (04 참조)

### SEC-013 · POST /api/v1/offerings/{id}/publications

- 서비스/담당: Broker / Broker · P1 · v1

- 목적: 공모 개시 요건을 확인해 투자자에게 상품을 공개합니다.
- 요청: expectedVersion
- 응답: offeringId, status, publicAt?
- 성공 HTTP: 200
- 처리/요구사항 근거: 신고·효력 확인 후 공개 · SEC-012·013
- 오류: 공통 + TOKEN/IDENTITY 해당 코드 (04 참조)

### SEC-014 · GET /api/v1/offerings/{id}/subscriptions

- 서비스/담당: Broker / Broker · P1 · v1
- 목적: 공모에 접수된 청약과 유효 여부를 확인합니다.
- 요청: status?
- 응답: subscriptionId, quantity, status
- 성공 HTTP: 200
- 처리/요구사항 근거: 마감·성립 판정·균등 배정 · SEC-014
- 오류: 공통 + TOKEN/IDENTITY 해당 코드 (04 참조)

### SEC-023 · POST /api/v1/securities/{id}/trading-activations

- 서비스/담당: Broker / Broker + 팀원 1 · P1 · v1
- 목적: 모의 거래 지원을 확인하고 종목의 주문 접수를 개시합니다.
- 요청: supportReference, expectedVersion
- 응답: securityId, status, openedAt?
- 성공 HTTP: 200
- 처리/요구사항 근거: 모의 거래 지원과 거래 개시 · SEC-021
- 오류: 공통 + TOKEN/IDENTITY 해당 코드 (04 참조)

### MTS-001 · GET /api/v1/accounts

- 서비스/담당: MTS / MTS · P1 · v1
- 목적: 로그인한 투자자에게 연결된 모의 증권계좌를 조회합니다.
- 요청: —

- 응답: accountId, status, subscriptionEnabled, tradingEnabled
- 성공 HTTP: 200
- 처리/요구사항 근거: 로그인 투자자와 연결된 Broker 계좌를 조회한다. 계좌가 없으면 404를 반환한다.
- 오류: 공통 + TOKEN/IDENTITY 해당 코드 (04 참조)

### MTS-005 · POST /api/v1/offerings/{id}/disclosure-acknowledgments

- 서비스/담당: MTS / MTS · P1 · v1
- 목적: 투자설명서 확인을 기록하고 청약 자격을 점검합니다.
- 요청: accountId, disclosureVersion. Idempotency-Key 헤더 필수.
- 응답: acknowledgmentId, eligible, reasonCodes[], checkedAt
- 성공 HTTP: 201
- 처리/요구사항 근거: 본인 계좌로 최신 공개 설명서에 대한 확인을 저장하고 계좌 상태·청약 허용 여부·접수 기간·투자자별 한도를 점검한다. 버전이 다르면 422 OFFER-004를 반환하며 확인을 저장하지 않는다.
- 오류: 공통 + TOKEN/IDENTITY 해당 코드 (04 참조)

### MTS-013 · POST /api/v1/order-validations

- 서비스/담당: MTS / MTS · P1 · v1
- 목적: 주문 전에 가용 잔고·주문 가능 좌수·예상 수수료를 확인합니다.
- 요청: accountId, securityId, side, quantity, limitPrice
- 응답: eligible, estimatedFee, requiredCash?, availableQuantity?, reasonCodes[]
- 성공 HTTP: 200
- 처리/요구사항 근거: 본인 계좌의 거래 가능 여부와 종목의 거래 상태를 점검한다. 매수는 가용 예수금과 수수료를 포함한 필요 금액을, 매도는 확정 잔고에서 예약 좌수를 뺀 가용 좌수를 비교한다. 예상 수수료는 종목 수수료율을 적용해 원 단위로 버린다. 주문 불가도 eligible=false 및 reasonCodes를 HTTP 200으로 반환한다. 잔고 예약은 실제 주문에서 처리한다.
- 오류: 공통 + TOKEN/IDENTITY 해당 코드 (04 참조)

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

### MTS-027 · POST /api/v1/accounts

- 서비스/담당: MTS / MTS · P1 · v2 추가
- 목적: 모의 증권계좌 개설
- 요청: 본문 없음. Idempotency-Key 헤더 필수.
- 응답: accountId, status, subscriptionEnabled, tradingEnabled
- 성공 HTTP: 202
- 처리/요구사항 근거: Broker가 기존 계좌를 반환하거나 모의 계좌를 개설한다. 신규 계좌는 PENDING이며 청약·거래 플래그는 false, 초기 예수금은 0원이다. 응답의 Location으로 본인 계좌를 조회한다. 데모 주소는 별도 운영 단계에서 연결한다.
- 오류: 공통 + TOKEN/IDENTITY 해당 코드 (04 참조)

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
- 처리/요구사항 근거: Owner 수동 배포 결과를 접수한다. 대표 등록 행과 검증 작업, 검증 원본(`broker.chain_registration_requests`)을 한 트랜잭션으로 저장한 뒤 202를 반환한다. 재시작 후 DB에 저장된 생성·설정 해시로 검증을 이어간다. 검증 결과는 기존 컨트랙트 등록·역할 테이블에 기록한다.
- 오류: 공통 + TOKEN/IDENTITY 해당 코드 (04 참조)

- 계약 주소: `contractAddresses`는 `identityRegistry`, `identityRegistryStorage`, `trustedIssuersRegistry`, `claimTopicsRegistry`, `compliance`, `initialIssuance`, `tradeSettlement`, `finalRedemption` 키를 갖는다. 토큰은 `tokenAddress`에 전달한다.
- 설정 해시: `setupTxHashes`에는 Owner가 제출한 업무 컨트랙트 3개의 직접 생성 거래 해시와, 별도로 제출한 종목 컨트랙트 설정 거래 해시를 담는다. 모든 증빙은 정규 확정 블록에서 확인한다.
- 검증 설정: Broker에 확인된 공개 `BLOCKCHAIN_TREX_FACTORY_ADDRESS`, `BLOCKCHAIN_OWNER_ADDRESS`, `BLOCKCHAIN_OPERATOR_ADDRESS`를 등록한다. 공개 주소가 준비되기 전에는 접수된 작업을 보존한다. `BLOCKCHAIN_REGISTRATION_POLL_INTERVAL_MS`로 재검증 주기를 설정한다. 검증은 RPC 조회로 수행하며 작업 행 잠금으로 같은 작업의 중복 처리를 막는다.
- 증빙: TREX Factory의 생성 이벤트와 salt 조회 결과, 사용 중인 T-REX 4.1.3, 공급량 0 및 정수 좌수, 컨트랙트 연결과 역할을 대조한다. 배포 코드의 SHA-256과 확인 기준 블록 해시를 보존한다.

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
- 요청: lifecycleStatus?, page?(기본 0), size?(기본 20, 1~100)
- 응답: items, page, size, totalCount. items 요소는 securityId, securityCode, name, lifecycleStatus, tradingStatus, version.
- 성공 HTTP: 200
- 처리/요구사항 근거: 활성 Broker 직원. 종목 코드 오름차순으로 정렬한다.
- 오류: 공통 + TOKEN/IDENTITY 해당 코드 (04 참조)

### SEC-051 · GET /api/v1/securities/{id}

- 서비스/담당: Broker / Broker + 팀원 1 · P1 · v2 추가
- 목적: 종목 상세
- 요청: —
- 응답: securityId, securityCode, name, lifecycleStatus, tradingStatus, version
- 성공 HTTP: 200
- 처리/요구사항 근거: 활성 Broker 직원. 종목을 찾을 수 없으면 404.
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

### Sepolia 실행 준비

Owner가 공식 IdFactory에 시연 지갑별 ONCHAINID를 준비하고, 신뢰된 ClaimIssuer로 토픽 1의 빈 데이터 클레임을 사전 발급한다. Broker는 기존 `BLOCKCHAIN_TREX_FACTORY_ADDRESS`를 사용해 지갑과 ONCHAINID의 연결을 확인한다.

종목별 TradingControls는 해당 Token, Operator 및 `transfersClosed()`를 지원하는 FinalRedemption으로 배포한다. SEC-043의 기존 종목 검증을 완료한 후 Owner가 TradingControls에 Token Agent를 부여한다. 승인된 공개 주소와 배포 런타임 코드의 SHA-256을 `BLOCKCHAIN_TRADING_CONTROLS_<대문자 및 밑줄로 표기한 종목 UUID>_ADDRESS`, `_CODE_HASH`로 Broker에 주입한다. Broker는 두 값을 검증하고 체인에서 Token, FinalRedemption, Operator 및 Agent 권한을 다시 확인한다.

`BLOCKCHAIN_DISPATCH_ENABLED=true`인 Broker의 작업 처리기가 보류된 신원 등록·거래 정지를 조건이 갖춰진 뒤 같은 작업 ID로 제출한다. 거래 제한·재개는 새 요청의 준비 조건이 충족될 때 접수한다. 제출 결과가 불명확한 거래는 저장한 해시로 조회한다.

### BC-001 · GET /api/v1/internal/blockchain/network-status

- 서비스/담당: Blockchain / 공통 · P0 · v1
- 목적: Sepolia 체인 ID와 확정 블록, 운영 계정의 가스 상태를 검사합니다.
- 요청: —
- 응답: chainId, latestBlock, finalizedBlock, writeEnabled, operatorFeeStatus
- 성공 HTTP: 200
- 처리/요구사항 근거: Sepolia 11155111 검증, 불일치 시 쓰기 차단 · BC-00-01~03·06·10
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
