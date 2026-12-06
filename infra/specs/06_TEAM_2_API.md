# 팀원 2 · 전송·발행·소각

첨부 v2의 API 및 업무 분담에 #92 전송 정책을 반영했다. 인증 부분의 세션 API는 설계안이다. 기존 Issuer·Broker·MTS JWT 구현은 이번 Flyway 적용 이후에도 유지된다.

로컬 테스트 시 [현재 구현된 인증 경로와 JWT 응답](02_API_SPEC.md#현재-구현된-인증-api)을 사용한다. 아래 인증 목록은 v2 설계 경로다.

## 서명과 재처리

팀원 3과의 전송·대사 계약은 [이슈 1 팀 간 연동 합의](06_TEAM_3_API.md#이슈-1-팀-간-연동-합의)를 참조한다. 종료 전에 Broker에 접수된 체결을 정리하는 기준은 [이슈 2 종료 경계](06_TEAM_3_API.md#이슈-2-종료-경계)를 참조한다.

Owner 1명당 Operator 1명이며 Broker 업무 서명에는 단일 Operator 계정을 사용한다. Owner 승인은 사람이 서명하고 매도 위임 승인에는 해당 투자자의 데모 계정을 사용한다.

팀원 2의 공통 전송 모듈은 업무 요청을 먼저 저장한다. 같은 서명 주소의 이전 제출 상태와 nonce 반영 여부를 확인하고 거래 초안을 만들 때 RPC의 `pending` nonce를 조회한다. 서명 완료 후 계산한 tx hash를 시도에 저장하고 커밋한 뒤 RPC에 전송한다. 다른 종목이나 업무도 같은 서명 주소를 사용하면 동일한 순서를 따른다.

팀원 3은 제출 결과가 불명확하면 기존 tx hash·nonce·업무 작업 키로 같은 시도를 조회한다. 영수증·예상 이벤트·확정 블록을 검증한 뒤 대사한다. 체인 성공 뒤 DB 반영이 실패하면 DB 반영만 재처리한다. 이 동작은 후속 백엔드 구현의 검수 기준이다.

팀원 2 백엔드 연동 개발 명세 v2

## 구현 순서 및 입력/출력

1. 공통 전송 모듈에서 서명 주소별 순차 제출·영수증·finality·작업 상태를 구현한다. 같은 업무의 작업 키를 유지한다.
2. 승인된 전자등록 및 최종 납입 명세 조회. 10,000좌 미달 발행 금지. 주소별 수량 합산·오름차순 정렬, keccak256(abi.encode(token,total,addresses,amounts)). ABI 실제 타 입 검증. 최초 발행 명세 고정.
3. Owner 승인 txHash 확인(정규 확정 블록, 발신자, 대상, 데이터, 승인 상태). unpauseForIssuance → issue → mint/batchMint (PDF에 기재된 이름; 실제 ABI 확인). 이벤트· 잔고·공급량 검증 → Broker 최초 원장 반영.
4. 종료: 신규 주문 차단 및 미결 처리 → pauseTransfers → 동일 확정 블록/장부 버전 스냅샷 → 현재 보유자 소각 명세 → Owner 승인 → redeem → burn/batchBurn → 원장 수량 0. DB 쓰기: INITIAL_ISSUANCE, ISSUANCE_MANIFEST_LINE, CLOSEOUT, REDEMPTION_MANIFEST_LINE, OWNER_APPROVAL, 공통 작업/시도. POSITION/원 장은 Broker 공통 반영 서비스 사용. 검수: 정상 10,000좌, 미달, 해시/승인 불일치, 중복 발행, 결과 불명, 발행 후 DB 장애, 미결 체결 차단, 유통 후 전량 소각.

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
| CEO-014 | GET | /api/v1/offerings/{id}/allocation-results | 모집 성립 여부와 최종 배정·유효 납입 집계를 확인합니다. | Issuer | P1 |
| CEO-015 | GET | /api/v1/securities/{id}/issuance-results | 온체인 발행과 고객계좌부 대사 완료 여부를 확인합니다. | Issuer | P1 |
| CEO-016 | GET | /api/v1/securities/{id}/funding-settlements | 기업에 지급될 조달금과 수수료·지급 상태를 확인합니다. | Issuer | P1 |
| CEO-017 | GET | /api/v1/securities/{id}/overview | 발행한 종목의 유통 중인 좌수와 생애주기 상태를 한눈에 확인합니다. | Issuer | P1 |
| CEO-018 | GET | /api/v1/securities/{id}/rights-summary | 종목의 확정 권리자 수와 권리 보유량을 집계로 확인합니다. | Issuer | P1 |
| CEO-019 | GET | /api/v1/securities/{id}/rights-events | 발행·이전·소멸에 따른 권리 수량 변경 이력을 집계로 확인합니다. | Issuer | P1 |
| CEO-020 | GET | /api/v1/securities/{id}/trading-summary | 매매 체결 수량과 실제 권리 이전이 확정된 수량을 비교합니다. | Issuer | P1 |
| CEO-025 | GET | /api/v1/securities/{id}/closeout | 사업 최종 정산과 토큰증권 전량 소각 결과를 확인합니다. | Issuer | P1 |
| SEC-015 | POST | /api/v1/offerings/{id}/allocation-runs | 청약 마감 후 모집 성립을 판정하고 배정을 확정합니다. | Broker | P1 |
| SEC-016 | POST | /api/v1/offerings/{id}/payment-reconciliations | 증거금을 납입에 충당하고 잔액 환불과 최종 유효 납입량을 확정합니다. | Broker | P1 |

| ID | Method | 경로 | 기능 | 개발 담당 | 우선순위 |
|---|---|---|---|---|---|
| SEC-017 | POST | /api/v1/offerings/{id}/electronic-registrations | 확정 납입 명세를 사용해 모의 전자등록을 | Broker | P1 |
| SEC-018 | POST | /api/v1/electronic-registrations/{id}/decisions | 모의 전자등록의 승인 여부와 승인 좌수를 기록합니다. | Broker | P1 |
| SEC-019 | POST | /api/v1/securities/{id}/issuances | 전자등록 승인과 배정 명세를 대조해 최초 발행 작업을 만듭니다. | Broker + 팀원 2 | P1 |
| SEC-020 | GET | /api/v1/issuances/{id} | Owner 승인, 온체인 발행, 고객계좌부 대사 진행 상태를 조회합니다. | Broker + 팀원 2 | P1 |
| SEC-021 | POST | /api/v1/issuances/{id}/owner-approvals | Owner가 제출한 발행 명세 승인 거래 해시를 등록합니다. | Broker + 팀원 2 | P1 |
| SEC-022 | POST | /api/v1/securities/{id}/funding-payouts | 발행과 대사가 끝난 뒤 발행인에게 모의 조달금 지급을 | Broker | P1 |
| SEC-031 | POST | /api/v1/securities/{id}/distribution-rounds | 기준 시각의 확정 잔고를 고정해 회차별 분배금을 계산합니다. | Broker | P1 |
| SEC-034 | POST | /api/v1/securities/{id}/closeouts | 신규 주문을 제한하고 미결 건을 정리해 종료 작업을 시작합니다. | Broker + 팀원 2 | P1 |
| SEC-035 | GET | /api/v1/closeouts/{id} | 이전 정지, 소각 명세, 미결 사유와 종료 진행을 확인합니다. | Broker + 팀원 2 | P1 |
| SEC-036 | POST | /api/v1/closeouts/{id}/owner-approvals | Owner가 제출한 최종 소각 명세 승인 거래 해시를 등록합니다. | Broker + 팀원 2 | P1 |
| MTS-006 | POST | /api/v1/offerings/{id}/subscriptions | 본인 계좌로 청약을 신청하고 증거금을 예약합니다. | MTS | P1 |
| MTS-007 | GET | /api/v1/subscriptions | 본인의 청약 내역을 공모와 상태별로 조회합니다. | MTS | P1 |
| MTS-008 | GET | /api/v1/subscriptions/{id} | 특정 청약의 배정 좌수, 납입 및 환불 결과를 확인합니다. | MTS | P1 |
| MTS-022 | GET | /api/v1/rights-extinguishments | 본인 보유 권리가 최종 소멸한 종목과 좌수를 확인합니다. | MTS | P1 |
| BC-005 | POST | /api/v1/internal/blockchain/issuance-operations | Owner 명세 승인 확인 후 정지 해제와 최초 발행을 실행합니다. | 팀원 2 | P1 |
| BC-008 | POST | /api/v1/internal/blockchain/pause-operations | 최종 잔고를 고정할 수 있도록 종목의 일반 이전을 정지합니다. | 팀원 2 | P1 |
| BC-009 | POST | /api/v1/internal/blockchain/redemption-operations | 승인된 종료 명세에 따라 종목의 남은 좌수를 전량 소각합니다. | 팀원 2 | P1 |
| SEC-054 | GET | /api/v1/issuances/{id}/manifest | 발행 승인 명세 조회 | Broker + 팀원 2 | P1 |
| SEC-055 | GET | /api/v1/closeouts/{id}/manifest | 소각 승인 명세 조회 | Broker + 팀원 2 | P1 |
| SEC-056 | GET | /api/v1/offerings/{id}/allocation-runs | 배정 결과 | Broker | P1 |
| SEC-057 | GET | /api/v1/offerings/{id}/payment-reconciliations | 납입 결과 | Broker | P1 |

| ID | Method | 경로 | 기능 | 개발 담당 | 우선순위 |
|---|---|---|---|---|---|
| SEC-058 | GET | /api/v1/electronic-registrations/{id} | 전자등록 결과 | Broker | P1 |

CEO-014~020·025의 Issuer → Broker 인증, 환경변수와 프로젝트 범위 검증은 [공통 API 명세의 Broker 내부 HTTP 인증](02_API_SPEC.md#broker-내부-http-인증)을 따른다.

### CEO-014 · GET /api/v1/offerings/{id}/allocation-results

- 서비스/담당: Issuer / Issuer · P1 · v1
- 목적: 모집 성립 여부와 최종 배정·유효 납입 집계를 확인합니다.
- 요청: —
- 응답: status, allocatedTotal, validPaidQuantity, failureReason?
- 성공 HTTP: 200
- 처리/요구사항 근거: 모집 성립·배정 집계 · CEO-022
- 오류: 공통 + OFFER 해당 코드 (04 참조)

### CEO-015 · GET /api/v1/securities/{id}/issuance-results

- 서비스/담당: Issuer / Issuer · P1 · v1
- 목적: 온체인 발행과 고객계좌부 대사 완료 여부를 확인합니다.
- 요청: —
- 응답: issuanceStatus, issuedQuantity, reconciledAt?
- 성공 HTTP: 200
- 처리/요구사항 근거: 발행·권리 등록 · CEO-024
- 오류: 공통 + ISSUE/REDEEM 해당 코드 (04 참조)

### CEO-016 · GET /api/v1/securities/{id}/funding-settlements

- 서비스/담당: Issuer / Issuer · P1 · v1
- 목적: 기업에 지급될 조달금과 수수료·지급 상태를 확인합니다.
- 요청: —
- 응답: raisedAmount, feeAmount, payableAmount, paidAmount, status
- 성공 HTTP: 200
- 처리/요구사항 근거: 모의 조달금 지급 · CEO-025

- 오류: 공통 + COMMON 해당 코드 (04 참조)

### CEO-017 · GET /api/v1/securities/{id}/overview

- 서비스/담당: Issuer / Issuer · P1 · v1
- 목적: 발행한 종목의 유통 중인 좌수와 생애주기 상태를 한눈에 확인합니다.
- 요청: asOf?
- 응답: securityId, lifecycleStatus, outstandingQuantity, holderCount, confirmedAt
- 성공 HTTP: 200
- 처리/요구사항 근거: 발행증권·권리자 집계, 실명·계좌 제외 · CEO-027·028·031
- 오류: 공통 + COMMON 해당 코드 (04 참조)

### CEO-018 · GET /api/v1/securities/{id}/rights-summary

- 서비스/담당: Issuer / Issuer · P1 · v1
- 목적: 종목의 확정 권리자 수와 권리 보유량을 집계로 확인합니다.
- 요청: asOf?
- 응답: securityId, lifecycleStatus, outstandingQuantity, holderCount, confirmedAt
- 성공 HTTP: 200
- 처리/요구사항 근거: 발행증권·권리자 집계, 실명·계좌 제외 · CEO-027·028·031
- 오류: 공통 + COMMON 해당 코드 (04 참조)

### CEO-019 · GET /api/v1/securities/{id}/rights-events

- 서비스/담당: Issuer / Issuer · P1 · v1
- 목적: 발행·이전·소멸에 따른 권리 수량 변경 이력을 집계로 확인합니다.
- 요청: from?, to?, eventType?
- 응답: {items, page, size, totalCount}. 각 항목은 eventType, aggregateQuantity, recordedAt을 반환합니다.
- 성공 HTTP: 200
- 처리/요구사항 근거: 권리변동 이력·체결과 이전 확정 구분 · CEO-029·030
- 오류: 공통 + COMMON 해당 코드 (04 참조)

### CEO-020 · GET /api/v1/securities/{id}/trading-summary

- 서비스/담당: Issuer / Issuer · P1 · v1
- 목적: 매매 체결 수량과 실제 권리 이전이 확정된 수량을 비교합니다.
- 요청: from?, to?, eventType?
- 응답: tradeCount, tradedQuantity, confirmedQuantity
- 성공 HTTP: 200
- 처리/요구사항 근거: 권리변동 이력·체결과 이전 확정 구분 · CEO-029·030
- 오류: 공통 + COMMON 해당 코드 (04 참조)

### CEO-025 · GET /api/v1/securities/{id}/closeout

- 서비스/담당: Issuer / Issuer · P1 · v1
- 목적: 사업 최종 정산과 토큰증권 전량 소각 결과를 확인합니다.
- 요청: —
- 응답: status, outstandingQuantity, extinguishedQuantity, reconciledAt?
- 성공 HTTP: 200
- 처리/요구사항 근거: 최종 정산·권리 소멸 집계 · CEO-037
- 오류: 공통 + COMMON 해당 코드 (04 참조)

공모 조건 확정·공개·청약 목록 조회(`SEC-011/013/014`)는 팀원 1 담당이다. 세부 명세는 [TEAM_1_API](06_TEAM_1_API.md#sec-011--post-apiv1offerings)를 참조한다.

#### Broker 공모·정산 구현 (#122)

- 청약 마감 후 확인된 유효 청약을 배정한다. 모집·납입 미달 시 공모를 취소하고 예약 증거금 전액을 해제한다. 미배정분 환불은 예약 해제이며, 현금 원장에는 실제 납입 차감만 기록한다.
- 전자등록은 확정 납입 결과만 접수하고 승인 좌수와 납입 좌수를 대조한다.
- 모의 조달금 지급은 발행 및 계좌부 대사 완료 후 기존 지급 기록에 원화 지급액을 저장한다. SEC-022는 지급 기록의 조회 경로(`GET /api/v1/securities/{id}/funding-payouts/{payoutId}`)를 Location으로 반환한다. 발행 수수료는 시연 계약 기준 2%다.
- SEC-031은 기준 시각 이전에 저장된 대사 일치 스냅샷과 장부 버전을 고정한다. 시연 투자자 배분율은 40%다. 응답의 `issuerAmount`는 원화 문자열이며, 분배 재원에서 투자자별 절사 후 지급 합계를 뺀 금액이다. 권리자 좌수가 0이면 `ON_HOLD`, 기업 귀속액은 null이다. 전체 투자자 분배액이 0원이면 지급 없이 완료한다.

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

### SEC-031 · POST /api/v1/securities/{id}/distribution-rounds

- 서비스/담당: Broker / Broker · P1 · v1
- 목적: 기준 시각의 확정 잔고를 고정해 회차별 분배금을 계산합니다.
- 요청: reportId, recordAt, timezone, distributableAmount
- 응답: roundId, snapshotId, status, issuerAmount. `issuerAmount`는 확정 분배 재원에서 투자자별 원 단위 절사 후 지급액 합계를 뺀 기업 귀속액이다. 원 단위 JSON 정수 문자열로 반환하며, 기준일 권리자 보유 좌수 합계가 0이면 `null`이다.
- 성공 HTTP: 201
- 처리/요구사항 근거: 실적 확정과 기준일 분배금 산정 · SEC-027. 기준 시각까지 저장된 대사 일치 스냅샷을 사용한다. 사용 가능한 스냅샷이 있더라도 대상 좌수 합계가 0이면 회차를 `ON_HOLD`로 기록하고 분배금을 산정하지 않는다.
- 오류: 기준 시각에 사용할 수 있는 대사 완료 스냅샷이 없으면 `409 COMMON-005`를 반환하고 회차를 생성하지 않는다. 그 밖의 오류는 공통 오류 코드를 따른다(04 참조).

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
- 응답: closeoutId, status, blockers[], statementHash?, operations[]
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

### MTS-006 · POST /api/v1/offerings/{id}/subscriptions

- 서비스/담당: MTS / MTS · P1 · v1
- 목적: 본인 계좌로 청약을 신청하고 증거금을 예약합니다.
- 요청: accountId, quantity, acknowledgmentId
- 응답: subscriptionId, status, quantity, requiredMargin
- 성공 HTTP: 201
- 처리/요구사항 근거: 청약 한도 재검사, 증거금 예약 · MTS-008
- 오류: 공통 + OFFER 해당 코드 (04 참조)

### MTS-007 · GET /api/v1/subscriptions

- 서비스/담당: MTS / MTS · P1 · v1
- 목적: 본인의 청약 내역을 공모와 상태별로 조회합니다.
- 요청: offeringId?, status?
- 응답: subscriptionId, quantity, allocatedQuantity?, paymentStatus, refundAmount?, status
- 성공 HTTP: 200
- 처리/요구사항 근거: 본인 청약·배정·납입·환불 · MTS-009·010
- 오류: 공통 + OFFER 해당 코드 (04 참조)

### MTS-008 · GET /api/v1/subscriptions/{id}

- 서비스/담당: MTS / MTS · P1 · v1
- 목적: 특정 청약의 배정 좌수, 납입 및 환불 결과를 확인합니다.
- 요청: offeringId?, status?
- 응답: subscriptionId, quantity, allocatedQuantity?, paymentStatus, refundAmount?, status
- 성공 HTTP: 200
- 처리/요구사항 근거: 본인 청약·배정·납입·환불 · MTS-009·010
- 오류: 공통 + OFFER 해당 코드 (04 참조)

### MTS-022 · GET /api/v1/rights-extinguishments

- 서비스/담당: MTS / MTS · P1 · v1
- 목적: 본인 보유 권리가 최종 소멸한 종목과 좌수를 확인합니다.
- 요청: securityId?
- 응답: securityId, extinguishedQuantity, extinguishedAt, status
- 성공 HTTP: 200
- 처리/요구사항 근거: 본인 소멸 이력 · MTS-021
- 오류: 공통 + COMMON 해당 코드 (04 참조)

### BC-005 · POST /api/v1/internal/blockchain/issuance-operations

- 서비스/담당: Blockchain / 팀원 2 · P1 · v1
- 목적: Owner 명세 승인 확인 후 정지 해제와 최초 발행을 실행합니다.
- 요청: issuanceId, ownerApprovalTxHash
- 응답: operationId, status, phase
- 성공 HTTP: 202
- 처리/요구사항 근거: 저장된 정렬 명세 및 Owner 승인 대조 → unpauseForIssuance → issue → mint/batchMint · BC-01-12·16
- 오류: 공통 + ISSUE/REDEEM 해당 코드 (04 참조)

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
