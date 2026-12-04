# 블록체인 우선 개발 API와 서비스 분담

첨부 v2의 API 및 업무 분담에 #92 전송 정책을 반영했다. 인증 부분의 세션 API는 설계안이다. 기존 Issuer·Broker·MTS JWT 구현은 이번 Flyway 적용 이후에도 유지된다.

로컬 테스트 시 [현재 구현된 인증 경로와 JWT 응답](02_API_SPEC.md#현재-구현된-인증-api)을 사용한다. 아래 Broker 인증 항목은 실제 구현 경로를 표시한다.

## 서명과 재처리

Owner 1명당 Operator 1명이며 Broker 업무 서명에는 단일 Operator 계정을 사용한다. Owner 승인은 사람이 서명하고 매도 위임 승인에는 해당 투자자의 데모 계정을 사용한다.

팀원 2의 공통 전송 모듈은 업무 요청을 먼저 저장한다. 같은 서명 주소의 이전 제출 상태와 nonce 반영 여부를 확인하고 거래 초안을 만들 때 RPC의 `pending` nonce를 조회한다. 서명 완료 후 계산한 tx hash를 시도에 저장하고 커밋한 뒤 RPC에 전송한다. 다른 종목이나 업무도 같은 서명 주소를 사용하면 동일한 순서를 따른다.

팀원 3은 제출 결과가 불명확하면 기존 tx hash·nonce·업무 작업 키로 같은 시도를 조회한다. 영수증·예상 이벤트·확정 블록을 검증한 뒤 대사한다. 체인 성공 뒤 DB 반영이 실패하면 DB 반영만 재처리한다. 이 동작은 후속 백엔드 구현의 검수 기준이다.

블록체인 우선 개발 API 및 서비스 분담 v2 P0 공통·인증 → P1 종목/신원 → 발행 → 이전 → 종료. P2 일반 업무도 병렬 착수 가능. P1은 의존성 분류이지 모두 블록체인 개발자가 작성한다는 의미가 아니다. 기존 공모·청약·현 금은 Broker 소유.

## v2 설계 공통 계약

- 모든 경로는 /api/v1 포함, 서비스별 호스트 구분. Blockchain은 broker 내부 Java 인터페이스이며 분리 배포 시에만 내부 HTTP로 노출. JSON camelCase, UUID/ID·좌수·원 화·주소·해시는 문자열(세 서비스의 사용자 ID는 bigint의 문자열 표현), 시각 ISO 8601 UTC, boolean/페이지 정수는 JSON 원시 타입. ?는 선택/미산출 nullable, []는 배열. 목록 GET은 page(0 이상), size(1~100)와 items,page,size,totalCount. 단건 GET은 path ID만 사용하며 원본의 status? 등은 목록 필터로 제한.
- 인증 설계 제안: 서비스별 서버 세션, Secure/HttpOnly/SameSite=Lax 쿠키, 세션 만료 30분 유휴(정책 확정 필요), 상태 변경 CSRF 검증, 로그인 요청 rate limit. 로그인/가입/ 로그아웃은 일반 업무 멱등 키 예외(가입 ID UNIQUE, 로그아웃 반복 안전). Broker 직원 사전 생성; 공개 가입 없음. 로그인 시 세션 회전. 로컬 HTTP 개발 환경만 Secure 예외 허용. 내부 호출은 서비스 인증+호출자 권한 전달.
- 업무 상태 변경 POST는 Idempotency-Key 필요. 동일 주체·route·key·본문은 기존 결과 반환; 변경 본문 409. 업무 고유 제약 별도. 202는 작업 영속화 완료, Location으로 조회. 신규 리소스 201, GET/동기 명령 200, logout 204. 공통 실패 400/401/403/404/409/422/429/500/503(상세는 [오류 코드](04_ERROR_CODE.md)). 비동기 실패는 failureCode. 업무 상태는 03_STATUS_CODE.md.
- 서버는 수량·가격·상태·계좌 소유권을 재검증; 본문에서 임의 주소/키/역할을 받지 않는다. 원화는 PostgreSQL, 좌수 권리는 Sepolia(11155111), Owner 수동 배포·승인, Operator 업무 실행. Owner 개인키 서버 전달 금지. 투자자 데모 키는 서버 보안 설정으로 제한하고 고객 지갑 UI 없음. OCR/실제 거래소 매칭 엔진 제외.
- 개별 API 성공 코드는 제안이며 비동기 처리 여부가 실제 구현과 다르면 문서와 함께 변경. 공통 오류 외 업무 오류는 도메인 코드 적용. 목록 필드는 items 요소 기준. 배열 객체 세부 DTO 및 실제 ABI 검증은 착수 전 확인.

## 공통 (4개)

| ID | Method | 경로 | 기능 | 개발 담당 | 우선순위 |
|---|---|---|---|---|---|
| BC-001 | GET | /api/v1/internal/blockchain/network-status | Sepolia 체인 ID와 확정 블록, 운영 계정의 가스 상태를 검사합니다. | 공통 | P0 |
| BC-010 | GET | /api/v1/internal/blockchain/operations/{id} | 작업 단계와 서명·제출·영수증 확인의 시도별 결과를 조회합니다. | 공통 | P0 |
| BC-011 | GET | /api/v1/internal/blockchain/transaction-attempts/{txHash} | 트랜잭션 해시로 내부 업무 작업과 연결된 제출 시도를 찾습니다. | 공통 | P0 |
| BC-012 | GET | /api/v1/internal/blockchain/securities/{id}/ledger-snapshots | 동일 확정 블록의 온체인 수량과 계좌부 비교 자료를 조회합니다. | 공통 | P0 |

## 팀원 1 (18개)

| ID | Method | 경로 | 기능 | 개발 담당 | 우선순위 |
|---|---|---|---|---|---|
| SEC-023 | POST | /api/v1/securities/{id}/trading-activations | 모의 거래 지원을 확인하고 종목의 주문 접수를 개시합니다. | Broker + 팀원 1 | P1 |
| BC-002 | POST | /api/v1/internal/blockchain/chain-registrations | Owner가 생성·설정한 종목을 검증하고 업무 종목에 연결합니다. | 팀원 1 | P1 |
| BC-003 | POST | /api/v1/internal/blockchain/identity-registrations | 검증된 투자자의 데모 주소를 Identity Registry에 등록합니다. | 팀원 1 | P1 |
| BC-004 | GET | /api/v1/internal/blockchain/eligibilities/{securityId}/{accountId} | 기준 블록에서 투자자 자격과 토큰 제한 상태를 조회합니다. | 팀원 1 | P1 |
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
| BC-013 | POST | /api/v1/internal/blockchain/restriction-operations | 동결/해제 실행 | 팀원 1 | P1 |
| BC-014 | POST | /api/v1/internal/blockchain/trading-control-operations | 거래 정지/재개 실행 | 팀원 1 | P1 |

## 팀원 2 (20개)

| ID | Method | 경로 | 기능 | 개발 담당 | 우선순위 |
|---|---|---|---|---|---|
| SEC-015 | POST | /api/v1/offerings/{id}/allocation-runs | 청약 마감 후 모집 성립을 판정하고 배정을 확정합니다. | Broker | P1 |
| SEC-016 | POST | /api/v1/offerings/{id}/payment-reconciliations | 증거금을 납입에 충당하고 잔액 환불과 최종 유효 납입량을 확정합니다. | Broker | P1 |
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
| BC-005 | POST | /api/v1/internal/blockchain/issuance-operations | Owner 명세 승인 확인 후 정지 해제와 최초 발행을 실행합니다. | 팀원 2 | P1 |
| BC-008 | POST | /api/v1/internal/blockchain/pause-operations | 최종 잔고를 고정할 수 있도록 종목의 일반 이전을 정지합니다. | 팀원 2 | P1 |
| BC-009 | POST | /api/v1/internal/blockchain/redemption-operations | 승인된 종료 명세에 따라 종목의 남은 좌수를 전량 소각합니다. | 팀원 2 | P1 |
| SEC-054 | GET | /api/v1/issuances/{id}/manifest | 발행 승인 명세 조회 | Broker + 팀원 2 | P1 |
| SEC-055 | GET | /api/v1/closeouts/{id}/manifest | 소각 승인 명세 조회 | Broker + 팀원 2 | P1 |
| SEC-056 | GET | /api/v1/offerings/{id}/allocation-runs | 배정 결과 | Broker | P1 |
| SEC-057 | GET | /api/v1/offerings/{id}/payment-reconciliations | 납입 결과 | Broker | P1 |
| SEC-058 | GET | /api/v1/electronic-registrations/{id} | 전자등록 결과 | Broker | P1 |

## 팀원 3 (10개)

| ID | Method | 경로 | 기능 | 개발 담당 | 우선순위 |
|---|---|---|---|---|---|
| SEC-024 | GET | /api/v1/orders | 관리 범위의 매수·매도 주문을 상태별로 조회합니다. | Broker | P1 |
| SEC-025 | GET | /api/v1/orders/{id} | 개별 주문의 체결량, 예약량, 현재 상태를 확인합니다. | Broker | P1 |
| SEC-026 | POST | /api/v1/executions | 모의 거래소 체결을 접수해 주문 검증과 결제를 시작합니다. | Broker + 팀원 3 | P1 |
| SEC-027 | GET | /api/v1/executions/{tradeId} | 개별 체결의 온체인 이전·원화 결제·계좌부 반영 상태를 확인합니다. | Broker + 팀원 3 | P1 |
| SEC-028 | GET | /api/v1/securities/{id}/positions | 종목별 계좌의 확정 보유 좌수와 예약 좌수를 조회합니다. | Broker + 팀원 3 | P1 |
| SEC-029 | GET | /api/v1/securities/{id}/rights-events | 종목의 발행·이전·소멸에 따른 계좌별 권리 변경 이력을 조회합니다. | Broker + 팀원 3 | P1 |
| SEC-037 | GET | /api/v1/reconciliation-cases | 원장 실패, 장부 불일치와 복구 대기 사례를 조회합니다. | Broker + 팀원 3 | P1 |
| SEC-038 | POST | /api/v1/reconciliation-cases/{id}/retries | 장부 불일치나 미확정 처리에 대해 수동 재처리를 | Broker + 팀원 3 | P1 |
| BC-006 | POST | /api/v1/internal/blockchain/transfer-approvals | 매도자 데모 키로 업무 컨트랙트에 필요한 한도를 위임합니다. | 팀원 3 | P1 |
| BC-007 | POST | /api/v1/internal/blockchain/transfer-operations | 검증된 체결 수량을 Operator가 업무 컨트랙트를 통해 이전합니다. | 팀원 3 | P1 |

## 팀원 1 연계 (4개)

| ID | Method | 경로 | 기능 | 개발 담당 | 우선순위 |
|---|---|---|---|---|---|
| MTS-001 | GET | /api/v1/accounts | 로그인한 투자자에게 연결된 모의 증권계좌를 조회합니다. | MTS | P1 |
| MTS-005 | POST | /api/v1/offerings/{id}/disclosure-acknowledgments | 투자설명서 확인을 기록하고 청약 자격을 점검합니다. | MTS | P1 |
| MTS-013 | POST | /api/v1/order-validations | 주문 전에 가용 잔고·주문 가능 좌수·예상 수수료를 확인합니다. | MTS | P1 |
| MTS-027 | POST | /api/v1/accounts | 모의 증권계좌 개설 | MTS | P1 |

## 팀원 2 연계 (4개)

| ID | Method | 경로 | 기능 | 개발 담당 | 우선순위 |
|---|---|---|---|---|---|
| MTS-006 | POST | /api/v1/offerings/{id}/subscriptions | 본인 계좌로 청약을 신청하고 증거금을 예약합니다. | MTS | P1 |
| MTS-007 | GET | /api/v1/subscriptions | 본인의 청약 내역을 공모와 상태별로 조회합니다. | MTS | P1 |
| MTS-008 | GET | /api/v1/subscriptions/{id} | 특정 청약의 배정 좌수, 납입 및 환불 결과를 확인합니다. | MTS | P1 |
| MTS-022 | GET | /api/v1/rights-extinguishments | 본인 보유 권리가 최종 소멸한 종목과 좌수를 확인합니다. | MTS | P1 |

## 팀원 3 연계 (11개)

| ID | Method | 경로 | 기능 | 개발 담당 | 우선순위 |
|---|---|---|---|---|---|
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

## 팀원 1·2 연계 (3개)

| ID | Method | 경로 | 기능 | 개발 담당 | 우선순위 |
|---|---|---|---|---|---|
| SEC-011 | POST | /api/v1/offerings | 발행 수량·가격·청약 한도·일정을 포함한 공모 조건을 확정합니다. | Broker | P1 |
| SEC-013 | POST | /api/v1/offerings/{id}/publications | 공모 개시 요건을 확인해 투자자에게 상품을 공개합니다. | Broker | P1 |
| SEC-014 | GET | /api/v1/offerings/{id}/subscriptions | 공모에 접수된 청약과 유효 여부를 확인합니다. | Broker | P1 |

## 팀원 2·3 연계 (8개)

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

## 서비스 일반 (51개)

| ID | Method | 경로 | 기능 | 개발 담당 | 우선순위 |
|---|---|---|---|---|---|
| CEO-001 | GET | /api/v1/companies/{companyId}/registration | 소속 기업의 승인·반려 상태와 사유를 확인합니다. | Issuer | P2 |
| CEO-002 | POST | /api/v1/projects | 승인된 기업의 신규 사업과 자금 사용 목적을 등록합니다. | Issuer | P2 |
| CEO-003 | POST | /api/v1/projects/{id}/documents | 사업 심사에 사용할 증빙 파일을 올리고 버전을 부여합니다. | Issuer | P2 |

| ID | Method | 경로 | 기능 | 개발 담당 | 우선순위 |
|---|---|---|---|---|---|
| CEO-004 | GET | /api/v1/projects | 소속 기업이 등록한 사업을 목록으로 확인합니다. | Issuer | P2 |
| CEO-005 | GET | /api/v1/projects/{id} | 특정 사업의 진행 상태와 연결된 공모·증권을 확인합니다. | Issuer | P2 |
| CEO-006 | POST | /api/v1/projects/{id}/review-requests | 제출된 증빙을 기준으로 증권사에 사업 심사를 | Issuer | P2 |
| CEO-007 | GET | /api/v1/projects/{id}/reviews | 사업 심사 결과와 승인·반려·보완 사유를 확인합니다. | Issuer | P2 |
| CEO-008 | GET | /api/v1/projects/{id}/valuations | 증권사가 기록한 모의 가치평가 결과를 확인합니다. | Issuer | P2 |
| CEO-009 | POST | /api/v1/projects/{id}/issuance-applications | 심사를 통과한 사업의 증권 발행을 신청합니다. | Issuer | P2 |
| CEO-010 | GET | /api/v1/projects/{id}/contracts | 증권사가 제시한 투자계약 조건과 현재 버전을 확인합니다. | Issuer | P2 |
| CEO-011 | POST | /api/v1/contracts/{id}/acceptances | 확인한 버전의 투자계약에 발행인이 동의합니다. | Issuer | P2 |
| CEO-012 | GET | /api/v1/offerings/{id} | 공모 일정·가격·목표 좌수와 청약 진행 상황을 확인합니다. | Issuer | P2 |
| CEO-013 | GET | /api/v1/offerings/{id}/subscription-trends | 시간대별 누적 청약 좌수와 금액을 확인합니다. | Issuer | P2 |
| CEO-021 | POST | /api/v1/projects/{id}/performance-reports | 사업 실적과 관련 증빙을 증권사에 제출합니다. | Issuer | P2 |
| CEO-022 | GET | /api/v1/projects/{id}/performance-reports | 제출한 실적 보고서의 검토 상태와 결과를 확인합니다. | Issuer | P2 |
| CEO-023 | GET | /api/v1/securities/{id}/distributions | 회차별 분배 기준일과 지급 예정·완료 금액을 확인합니다. | Issuer | P2 |
| CEO-024 | POST | /api/v1/distributions/{id}/payout-requests | 확정된 분배 회차에 대해 모의 지급 처리를 | Issuer | P2 |
| SEC-001 | GET | /api/v1/companies | 관리 범위 내 기업과 등록 승인 상태를 조회합니다. | Broker | P2 |
| SEC-002 | POST | /api/v1/companies/{id}/registration-decisions | 기업 등록을 승인하거나 반려하고 판단 사유를 기록합니다. | Broker | P2 |
| SEC-003 | GET | /api/v1/project-reviews | 증권사에 접수된 사업 심사 작업을 목록으로 확인합니다. | Broker | P2 |
| SEC-004 | GET | /api/v1/project-reviews/{id} | 개별 심사의 증빙과 처리 상태를 상세 조회합니다. | Broker | P2 |
| SEC-005 | POST | /api/v1/project-reviews/{id}/decisions | 사업 심사 결과를 확정하고 사유를 남깁니다. | Broker | P2 |
| SEC-006 | POST | /api/v1/project-reviews/{id}/supplement-requests | 누락된 증빙이나 정정할 항목을 발행인에게 | Broker | P2 |
| SEC-007 | POST | /api/v1/project-reviews/{id}/valuations | 모의 외부 심사와 가치평가 결과를 기록합니다. | Broker | P2 |

| ID | Method | 경로 | 기능 | 개발 담당 | 우선순위 |
|---|---|---|---|---|---|
| SEC-008 | GET | /api/v1/issuance-applications | 승인된 사업이 제출한 발행 신청을 확인합니다. | Broker | P2 |
| SEC-009 | POST | /api/v1/issuance-applications/{id}/decisions | 증권 발행 신청의 승인·반려 여부를 확정합니다. | Broker | P2 |
| SEC-010 | POST | /api/v1/issuance-applications/{id}/contracts | 발행인에게 제시할 투자계약의 조건과 버전을 등록합니다. | Broker | P2 |
| SEC-012 | POST | /api/v1/offerings/{id}/filing-results | 모의 증권 신고 결과와 효력 발생 시각을 기록합니다. | Broker | P2 |
| SEC-030 | POST | /api/v1/performance-reports/{id}/decisions | 발행인이 제출한 실적을 검토하고 결과를 확정합니다. | Broker | P2 |
| SEC-032 | POST | /api/v1/distributions/{id}/payments | 승인된 지급 | Broker | P2 |
| SEC-033 | GET | /api/v1/distributions/{id}/payments | 회차별 지급 결과와 지급 대기·실패 건을 조회합니다. | Broker | P2 |
| MTS-003 | GET | /api/v1/offerings | 공개된 공모 상품을 목록에서 탐색합니다. | MTS | P2 |
| MTS-004 | GET | /api/v1/offerings/{id} | 개별 공모의 조건, 위험 요약, 투자설명서 버전을 확인합니다. | MTS | P2 |
| MTS-020 | GET | /api/v1/distributions | 참여한 분배 회차와 지급 상태를 목록으로 조회합니다. | MTS | P2 |
| MTS-021 | GET | /api/v1/distributions/{id} | 개별 분배 회차의 본인 기준 좌수와 지급액을 확인합니다. | MTS | P2 |
| CEO-026 | POST | /api/v1/auth/signup | 회원가입 | Issuer | P0 |
| CEO-027 | POST | /api/v1/auth/login | 로그인 | Issuer | P0 |
| CEO-028 | POST | /api/v1/auth/logout | 로그아웃 | Issuer | P0 |
| CEO-029 | GET | /api/v1/auth/me | 현재 사용자 조회 | Issuer | P0 |
| SEC-039 | POST | /api/v1/broker/auth/login | 로그인 | Broker | P0 |
| SEC-040 | POST | /api/v1/broker/auth/logout | 로그아웃 | Broker | P0 |
| SEC-041 | GET | /api/v1/broker/auth/me | 현재 사용자 조회 | Broker | P0 |
| MTS-023 | POST | /api/v1/auth/signup | 회원가입 | MTS | P0 |
| MTS-024 | POST | /api/v1/auth/login | 로그인 | MTS | P0 |
| MTS-025 | POST | /api/v1/auth/logout | 로그아웃 | MTS | P0 |

| ID | Method | 경로 | 기능 | 개발 담당 | 우선순위 |
|---|---|---|---|---|---|
| MTS-026 | GET | /api/v1/auth/me | 현재 사용자 조회 | MTS | P0 |
| CEO-030 | POST | /api/v1/companies | 기업 등록 | Issuer | P2 |
| CEO-031 | POST | /api/v1/companies/{companyId}/documents | 기업 증빙 등록 | Issuer | P2 |
| CEO-032 | POST | /api/v1/projects/{id}/review-supplements | 보완 자료 제출 | Issuer | P2 |
| SEC-059 | GET | /api/v1/performance-reports | 실적 목록 | Broker | P2 |
| SEC-060 | GET | /api/v1/performance-reports/{id} | 실적 상세 | Broker | P2 |
