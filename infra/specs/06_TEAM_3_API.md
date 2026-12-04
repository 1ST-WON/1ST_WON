# 팀원 3 · 체결·권리 이전·대사

첨부 v2의 API 및 업무 분담에 #92 전송 정책을 반영했다. 인증 부분의 세션 API는 설계안이다. 기존 Issuer·Broker·MTS JWT 구현은 이번 Flyway 적용 이후에도 유지된다.

로컬 테스트 시 [현재 구현된 인증 경로와 JWT 응답](02_API_SPEC.md#현재-구현된-인증-api)을 사용한다. 아래 인증 목록은 v2 설계 경로다.

## 서명과 재처리

Owner 1명당 Operator 1명이며 Broker 업무 서명에는 단일 Operator 계정을 사용한다. Owner 승인은 사람이 서명하고 매도 위임 승인에는 해당 투자자의 데모 계정을 사용한다.

팀원 2의 공통 전송 모듈은 업무 요청을 먼저 저장한다. 같은 서명 주소의 이전 제출 상태와 nonce 반영 여부를 확인하고 거래 초안을 만들 때 RPC의 `pending` nonce를 조회한다. 서명 완료 후 계산한 tx hash를 시도에 저장하고 커밋한 뒤 RPC에 전송한다. 다른 종목이나 업무도 같은 서명 주소를 사용하면 동일한 순서를 따른다.

팀원 3은 제출 결과가 불명확하면 기존 tx hash·nonce·업무 작업 키로 같은 시도를 조회한다. 영수증·예상 이벤트·확정 블록을 검증한 뒤 대사한다. 체인 성공 뒤 DB 반영이 실패하면 DB 반영만 재처리한다. 이 동작은 후속 백엔드 구현의 검수 기준이다.

팀원 3 백엔드 연동 개발 명세 v2

## 이슈 1 팀 간 연동 합의

Broker 내부 Java 연동 기준이다. 실제 클래스·메서드와 오류 타입은 각 담당 모듈에 맞춰 연결한다.

### 팀원 1 조회 계약

| 조회 | 입력 | 반환 및 검증 기준 |
|---|---|---|
| 종목의 검증된 컨트랙트 | `securityId`, `chainId` | Token·Settlement 주소, 등록 상태, 등록 ID나 버전이 있으면 함께 반환한다. 미등록과 검증 중을 구분한다. 기존 `SEC-052`와 등록 데이터를 공유한다. |
| 계좌의 활성 데모 주소 | `accountId`, `chainId` | `bindingId`와 주소를 반환하고 활성 매핑 없음과 계좌 거래 상태를 확인할 수 있게 한다. 기존 `SEC-049`의 매핑을 사용한다. 팀원 3은 접수 시 사용한 매핑을 저장하고 제출 직전에 다시 읽는다. 매핑이 바뀌면 작업을 보류한다. |
| 지정 블록의 자격·거래 제한 | `securityId`, `accountId`, 선택 `blockHash` | 기존 `BC-004`의 `verified`, `addressFrozen`, `frozenQuantity`, `paused`와 실제 사용한 `blockHash`, 검사한 주소 또는 `bindingId`를 반환한다. 블록 미지정 시 선택 기준을 공유하고, 미등록·자격 미충족·RPC 실패를 구분한다. 매도·매수 계좌는 같은 블록으로 확인한다. |

### 팀원 2 공통 전송과 대사

- 팀원 3은 검증된 업무 식별자, 서명 역할, 호출 대상과 인자를 공통 전송에 넘겨 `operationId`를 받는다. `BC-006`의 서명자는 매도자 데모 계정이고, `BC-007`의 서명자는 Broker Operator다. 첫 1:1 검증에서 allowance가 부족하면 해당 주문에 필요한 좌수만 승인한다.
- 팀원 2는 체인·서명 주소별로 전송 순서와 nonce를 관리하고, 서명한 `txHash`와 nonce를 제출 전에 저장한다. 팀원 3은 `BC-001/010/011`을 재사용하고, 결과 불명은 기존 시도로 추적한다. 이전 작업의 전송 차례가 오면 워커가 서명 직전에 팀원 3의 검증을 호출한다.
- 최초 발행·소각의 증빙은 팀원 2가, 이전의 `TradeSettled`·`Transfer` 증빙은 팀원 3이 검증한다. 발행·이전·소각은 공통 계좌부 반영 경로와 스냅샷을 사용한다. 대사에는 `snapshotId`, `blockHash`, `ledgerVersion`을 고정한다. 대응 장부 버전이 확보되기 전에는 대기하고, 이전이 확정된 뒤 DB 반영만 실패하면 같은 증빙으로 DB 반영을 재처리한다.
- 최초 발행과 계좌부 대사가 끝나면 거래 개시 단계로 넘긴다. 종료에서는 미결 체결·장부 미반영·대사 차이·미완료 지급을 정리한 뒤 일반 이전을 정지하고 소각 기준 스냅샷을 고정한다. 공통 계좌부 반영의 담당 및 트랜잭션 경계는 연동 시 확정한다.

## 이슈 2 종료 경계

`SEC-026`과 `SEC-034`에 적용한다. 증권사 직원이 모의 체결을 입력하며, 종료 경계는 Broker에 체결과 양쪽 예약이 커밋됐는지로 판정한다.

1. 종료 시작과 신규 체결 접수는 같은 종목 행을 잠근다. 거래 상태 확인과 체결·양쪽 예약 저장은 한 트랜잭션에서 수행한다. 같은 `tradeId`와 같은 내용의 재요청은 종료 이후에도 기존 결과를 반환한다.
2. 종료 시작 시 신규 주문과 체결 접수를 닫는다. 종료 이후 처음 도착한 체결은 `executedAt`이 종료 이전이어도 `409 (TRADE-004)`로 거절한다. 종료 전에 접수된 체결의 결제 대기와 제출 결과 불명은 미결 건으로 추적하며 관련 예약을 유지한다.
3. 정리 단계에서는 접수·예약된 체결의 `BC-007` 처리를 허용하고 서명 직전 검증을 적용한다. 미결 체결·결제·대사를 정리한 뒤 일반 이전 정지 작업을 등록한다. 정지 등록 이후 새 `settle` 서명을 차단하며 기존 시도 조회와 DB 복구를 계속할 수 있다.
4. 체결을 넘기기 전에 매도 주문에서 체결 좌수, 매수 주문에서 체결 단가 × 좌수와 매수 수수료를 충당할 원화를 각각 `execution_reservations`에 배정한다. 이미 다른 체결에 배정된 몫과 해제된 예약은 가용량에서 제외한다. 주문 취소는 미체결 잔량을 해제하고, 접수된 체결의 예약은 결제나 해당 체결의 정리 절차에서 처리한다.

## 구현 순서 및 입력/출력

1. 공통 이벤트 디코딩·대사·재처리 모듈. 동일 이벤트 1회 처리, 계좌부 양쪽 기재 분리. finalized 블록과 장부 버전으로 검증.
2. 매도 주문 예약/Allowance 확인. 필요한 경우 매도자 데모 signer로 approve(증권사 Operator로 대체 금지), 충분하면 제출 생략. 승인 경쟁/부분체결 예약 합계 검증.
3. tradeId로 EXECUTION 조회, 양쪽 주문·종목·잔량·현금/좌수 예약·매수자 자격 검증. 매도 주소 및 수량을 서버가 결정. Operator settle → transferFrom (실제 ABI 확인). 동일 tradeId·본문 기존 결과, 다른 본문 409.
4. receipt 성공 + Transfer 이벤트 + finalized 확인 → Broker 단일 DB 트랜잭션으로 현금/수수료, 양쪽 권리, 예약 소진, 상태 갱신. 체인 성공 후 DB 실패는 DB만 재처리. 결과 불명은 기존 해시/workKey/nonce 조회.
5. MTS/Issuer 조회는 Broker 원장 사용. 사업 종료 전에 미확정 체결 해결. DB 쓰기: 공통 CHAIN_EVENT, LEDGER_SNAPSHOT, SNAPSHOT_BALANCE, RECONCILIATION_CASE/ACTION; EXECUTION/CASH_SETTLEMENT/POSITION/원장 갱신은 Broker 도메인 서비스. 주문 매칭 엔진 개발 제외. 검수: 정상 이전, T1/T2 부 분체결, 동일 체결 중복, 초과 체결, 동결, 부족 잔고, 취소 경합, RPC 유실, DB 실패 재처리.

## v2 설계 공통 계약

- 모든 경로는 /api/v1 포함, 서비스별 호스트 구분. Blockchain은 broker 내부 Java 인터페이스이며 분리 배포 시에만 내부 HTTP로 노출. JSON camelCase, UUID/ID·좌수·원 화·주소·해시는 문자열(세 서비스의 사용자 ID는 bigint의 문자열 표현), 시각 ISO 8601 UTC, boolean/페이지 정수는 JSON 원시 타입. ?는 선택/미산출 nullable, []는 배열. 목록 GET은 page(0 이상), size(1~100)와 items,page,size,totalCount. 단건 GET은 path ID만 사용하며 원본의 status? 등은 목록 필터로 제한.
- 인증 설계 제안: 서비스별 서버 세션, Secure/HttpOnly/SameSite=Lax 쿠키, 세션 만료 30분 유휴(정책 확정 필요), 상태 변경 CSRF 검증, 로그인 요청 rate limit. 로그인/가입/ 로그아웃은 일반 업무 멱등 키 예외(가입 ID UNIQUE, 로그아웃 반복 안전). Broker 직원 사전 생성; 공개 가입 없음. 로그인 시 세션 회전. 로컬 HTTP 개발 환경만 Secure 예외 허용. 내부 호출은 서비스 인증+호출자 권한 전달.
- 업무 상태 변경 POST는 Idempotency-Key 필요. 동일 주체·route·key·본문은 기존 결과 반환; 변경 본문 409. 업무 고유 제약 별도. 202는 작업 영속화 완료, Location으로 조회. 신규 리소스 201, GET/동기 명령 200, logout 204. 공통 실패 400/401/403/404/409/422/429/500/503(상세는 [오류 코드](04_ERROR_CODE.md)). 비동기 실패는 failureCode. 업무 상태는 03_STATUS_CODE.md.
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
| SEC-024 | GET | /api/v1/orders | 관리 범위의 매수·매도 주문을 상태별로 조회합니다. | Broker | P1 |
| SEC-025 | GET | /api/v1/orders/{id} | 개별 주문의 체결량, 예약량, 현재 상태를 확인합니다. | Broker | P1 |
| SEC-026 | POST | /api/v1/executions | 모의 거래소 체결을 접수해 주문 검증과 결제를 시작합니다. | Broker + 팀원 3 | P1 |
| SEC-027 | GET | /api/v1/executions/{tradeId} | 개별 체결의 온체인 이전·원화 결제·계좌부 반영 상태를 확인합니다. | Broker + 팀원 3 | P1 |
| SEC-028 | GET | /api/v1/securities/{id}/positions | 종목별 계좌의 확정 보유 좌수와 예약 좌수를 조회합니다. | Broker + 팀원 3 | P1 |

| ID | Method | 경로 | 기능 | 개발 담당 | 우선순위 |
|---|---|---|---|---|---|
| SEC-029 | GET | /api/v1/securities/{id}/rights-events | 종목의 발행·이전·소멸에 따른 계좌별 권리 변경 이력을 조회합니다. | Broker + 팀원 3 | P1 |
| SEC-037 | GET | /api/v1/reconciliation-cases | 원장 실패, 장부 불일치와 복구 대기 사례를 조회합니다. | Broker + 팀원 3 | P1 |
| SEC-038 | POST | /api/v1/reconciliation-cases/{id}/retries | 장부 불일치나 미확정 처리에 대해 수동 재처리를 | Broker + 팀원 3 | P1 |
| MTS-002 | GET | /api/v1/accounts/{id}/cash-balances | 본인 계좌의 사용 가능·예약·출금 가능 원화를 확인합니다. | MTS | P1 |
| MTS-009 | GET | /api/v1/positions | 본인의 종목별 확정 보유 좌수와 예약량을 조회합니다. | MTS | P1 |
| MTS-010 | GET | /api/v1/positions/{securityId} | 특정 종목의 확정 잔고와 매도 가능 좌수를 확인합니다. | MTS | P1 |
| MTS-011 | GET | /api/v1/tradable-securities | 현재 주문할 수 있는 종목을 조회합니다. | MTS | P1 |
| MTS-012 | GET | /api/v1/tradable-securities/{id} | 특정 종목의 주문 가능 조건과 수수료율을 조회합니다. | MTS | P1 |
| MTS-014 | POST | /api/v1/orders | 본인 계좌로 매수·매도 주문을 접수합니다. | MTS | P1 |
| MTS-015 | GET | /api/v1/orders | 본인의 주문 목록을 조회합니다. | MTS | P1 |
| MTS-016 | GET | /api/v1/orders/{id} | 개별 주문의 체결량, 미체결량과 예약 상태를 확인합니다. | MTS | P1 |
| MTS-017 | POST | /api/v1/orders/{id}/cancellations | 개별 주문의 미체결 잔량을 취소합니다. | MTS | P1 |
| MTS-018 | GET | /api/v1/executions | 본인이 참여한 체결을 주문·종목별로 조회합니다. | MTS | P1 |
| MTS-019 | GET | /api/v1/executions/{tradeId} | 개별 체결의 원화 결제와 권리 이전 확정 여부를 확인합니다. | MTS | P1 |
| BC-006 | POST | /api/v1/internal/blockchain/transfer-approvals | 매도자 데모 키로 업무 컨트랙트에 필요한 한도를 위임합니다. | 팀원 3 | P1 |
| BC-007 | POST | /api/v1/internal/blockchain/transfer-operations | 검증된 체결 수량을 Operator가 업무 컨트랙트를 통해 이전합니다. | 팀원 3 | P1 |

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
- 응답: eventType, aggregateQuantity, recordedAt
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

### SEC-024 · GET /api/v1/orders

- 서비스/담당: Broker / Broker · P1 · v1
- 목적: 관리 범위의 매수·매도 주문을 상태별로 조회합니다.
- 요청: securityId?, status?, page?, size?
- 응답: orderId, side, quantity, filledQuantity, reservedQuantity, status
- 성공 HTTP: 200
- 처리/요구사항 근거: 주문 접수·거래소 응답 상태 · SEC-022
- 오류: 공통 + TRADE/BC 해당 코드 (04 참조)

### SEC-025 · GET /api/v1/orders/{id}

- 서비스/담당: Broker / Broker · P1 · v1
- 목적: 개별 주문의 체결량, 예약량, 현재 상태를 확인합니다.
- 요청: —
- 응답: orderId, side, quantity, filledQuantity, reservedQuantity, status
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
- 오류: 공통 + TRADE/BC 해당 코드 (04 참조)

### SEC-027 · GET /api/v1/executions/{tradeId}

- 서비스/담당: Broker / Broker + 팀원 3 · P1 · v1
- 목적: 개별 체결의 온체인 이전·원화 결제·계좌부 반영 상태를 확인합니다.
- 요청: —
- 응답: tradeId, status, chainStatus, cashStatus, ledgerStatus, txHash?
- 성공 HTTP: 200
- 처리/요구사항 근거: 활성 Broker STAFF가 저장된 체결 상태를 조회합니다.
- 오류: 공통 + TRADE/BC 해당 코드 (04 참조)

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

### SEC-037 · GET /api/v1/reconciliation-cases

- 서비스/담당: Broker / Broker + 팀원 3 · P1 · v1
- 목적: 원장 실패, 장부 불일치와 복구 대기 사례를 조회합니다.
- 요청: status?, txHash?, page?, size?
- 응답: caseId, status, mismatchDetails, operationId, action(최근 조치, 없으면 null)
- 성공 HTTP: 200
- 처리/요구사항 근거: 수동 재처리·감사 이력, 원장 성공 시 DB만 복구 · SEC-031
- 오류: 공통 + TRADE/BC 해당 코드 (04 참조)

### SEC-038 · POST /api/v1/reconciliation-cases/{id}/retries

- 서비스/담당: Broker / Broker + 팀원 3 · P1 · v1
- 목적: 확정된 체결 이전의 DB 반영 실패 사례를 수동 재처리합니다.
- 요청: Idempotency-Key 헤더, reason(공백 불가, 최대 1,000자)
- 응답: caseId, status, mismatchDetails, operationId, action
- 성공 HTTP: 202
- 처리/요구사항 근거: 활성 Broker STAFF가 확정된 체결 이전의 DB 반영 실패(BC-007)만 접수합니다. 같은 사례의 대기 요청은 재사용합니다. 요청자·사유를 기록하고 기존 확정 증빙으로 원화·증권·예약을 한 트랜잭션에서 반영합니다. 대사가 일치하면 RESOLVED, 증빙이나 예약이 맞지 않으면 ON_HOLD입니다. 결과 불명(BC-005)은 기존 체인 작업에서 조회하며, 잔고 불일치(BC-008)는 조사 대상으로 유지합니다. · SEC-031
- 오류: 공통 + TRADE/BC 해당 코드 (04 참조)

### MTS-002 · GET /api/v1/accounts/{id}/cash-balances

- 서비스/담당: MTS / MTS · P1 · v1
- 목적: 본인 계좌의 사용 가능·예약·출금 가능 원화를 확인합니다.
- 요청: —
- 응답: availableAmount, withdrawableAmount, reservedAmount
- 성공 HTTP: 200
- 조회 기준: 본인 계좌의 사용 가능액은 확정 원화에서 예약 원화를 뺀 값입니다. 별도 출금 제한이 없는 데모에서 출금 가능액은 사용 가능액과 같습니다. 원화 잔고 행이 없는 본인 계좌는 0원을 반환합니다.
- 처리/요구사항 근거: 본인 계좌 상태·예수금 · MTS-003·004
- 오류: 공통 + TRADE/BC 해당 코드 (04 참조)

### MTS-009 · GET /api/v1/positions

- 서비스/담당: MTS / MTS · P1 · v1
- 목적: 본인의 종목별 확정 보유 좌수와 예약량을 조회합니다.
- 요청: accountId?, page?, size?
- 응답: securityId, confirmedQuantity, reservedQuantity, availableQuantity, asOf
- 조회 기준: accountId 생략 시 활성 계좌가 하나면 그 계좌를 사용합니다. 여러 개면 계좌 지정을 요청합니다. availableQuantity는 확정 좌수에서 예약 좌수를 뺀 값이며, asOf는 조회 기준 시각입니다.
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

### MTS-014 · POST /api/v1/orders

- 서비스/담당: MTS / MTS · P1 · v1
- 목적: 본인 계좌로 매수·매도 주문을 접수합니다.
- 요청: accountId, securityId, side, quantity, limitPrice
- 응답: orderId, status, filledQuantity, remainingQuantity, reservedQuantity?, reservedCash?, version
- 성공 HTTP: 202
- 처리/요구사항 근거: 직원 수동 체결 데모에서는 Broker가 주문과 자산 예약을 함께 커밋하면 주문을 OPEN으로 처리합니다. 매수는 지정가 × 좌수에 매수 수수료를 더한 원화, 매도는 주문 좌수를 예약합니다. Idempotency-Key 필수 · MTS-014·015
- 오류: 공통 + TRADE/BC 해당 코드 (04 참조)

### MTS-015 · GET /api/v1/orders

- 서비스/담당: MTS / MTS · P1 · v1
- 목적: 본인의 주문 목록을 조회합니다.
- 요청: status?, page?, size?
- 응답: orderId, status, filledQuantity, remainingQuantity, reservedQuantity?, reservedCash?, version
- 성공 HTTP: 200
- 처리/요구사항 근거: 잔고 예약과 모의 거래소 전달 · MTS-014·015
- 오류: 공통 + TRADE/BC 해당 코드 (04 참조)

### MTS-016 · GET /api/v1/orders/{id}

- 서비스/담당: MTS / MTS · P1 · v1
- 목적: 개별 주문의 체결량, 미체결량과 예약 상태를 확인합니다.
- 요청: —
- 응답: orderId, status, filledQuantity, remainingQuantity, reservedQuantity?, reservedCash?, version
- 성공 HTTP: 200
- 처리/요구사항 근거: 잔고 예약과 모의 거래소 전달 · MTS-014·015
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

### BC-006 · POST /api/v1/internal/blockchain/transfer-approvals

- 서비스/담당: Blockchain / 팀원 3 · P1 · v1
- 목적: 매도자 데모 키로 업무 컨트랙트에 필요한 한도를 위임합니다.
- 요청: sellOrderId, requiredAllowance
- 응답: operationId, status, txHash?
- 성공 HTTP: 202
- 처리/요구사항 근거: 해당 투자자 데모 키로 approve. 충분하면 제출 생략 · BC-00-02·02-16
- Broker 내부 처리: 필요한 한도는 양수이며 매도 예약 좌수 이하여야 합니다. 한도가 부족하면 필요한 한도 전체를 승인 요청합니다. 성공이 확정되면 매도자 서명 주소와 체인을 확인하고 영수증의 확정 블록에서 한도를 조회합니다.
- 오류: 공통 + TRADE/BC 해당 코드 (04 참조)

### BC-007 · POST /api/v1/internal/blockchain/transfer-operations

- 서비스/담당: Blockchain / 팀원 3 · P1 · v1
- 목적: 검증된 체결 수량을 Operator가 업무 컨트랙트를 통해 이전합니다.
- 요청: tradeId
- 응답: operationId, status, workKey
- 성공 HTTP: 202
- 처리/요구사항 근거: 검증·예약된 체결에서 주소와 수량 도출 → Operator settle → transferFrom · BC-02-16·20·24
- Broker 내부 처리: 체결별로 기존 작업과 `workKey`를 재사용합니다. 전송 차례가 오면 서명 직전에 컨트랙트, 주소 매핑, 자격·거래 제한, 위임 한도를 재확인합니다. 같은 확정 거래의 `TradeSettled`와 `Transfer`를 체결 정보와 대조하며, 제출 결과가 불명확하면 기존 시도를 조회합니다.
- 공통 전송 연동: `BC-006`은 투자자 서명과 매도자 매핑 ID를, `BC-007`은 Operator 서명과 접수 시 확정한 이전 정보를 공통 전송 작업에 전달합니다. 이전 상태 조회가 연결되기 전에는 이전 거래의 서명을 대기하고, 재검증에서 조건이 바뀌면 작업을 보류합니다.
- 오류: 공통 + TRADE/BC 해당 코드 (04 참조)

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
