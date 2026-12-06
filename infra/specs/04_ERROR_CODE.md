# 오류 코드

## 현재 실행 중인 Issuer·Broker·MTS 인증 API

로컬 JWT 인증과 Broker #174의 갱신 오류에 아래 코드 체계를 적용한다. Refresh Token이 없거나 만료·폐기되면 401 AUTH-004, 활성 계정이 아니면 403 AUTH-002, 브라우저 인증 헤더가 없거나 올바르지 않으면 403 COMMON-003이다.

| 코드 | HTTP | 현재 구현 |
|---|---|---|
| COMMON-001 | 400 | 입력값 오류 |
| COMMON-002 | 415 | 지원하지 않는 요청 형식 |
| COMMON-003 | 403 | 접근 권한 부족 |
| COMMON-004 | 404 | 리소스 없음(접근할 수 없는 리소스도 같은 응답으로 숨김) |
| COMMON-005 | 409 | 상태 또는 버전 충돌(대상이 확인한 상태·버전에서 바뀜. 최신 상태를 보고 새 멱등 키로 다시 요청) |
| COMMON-006 | 409 | 같은 멱등 키에 다른 본문 |
| COMMON-007 | 422 | 업무 조건 미충족 |
| COMMON-009 | 503 | 일시 장애(외부 저장소·Broker 등 의존 서비스의 5xx·429·연결 실패·시간 초과. 다시 시도 가능) |
| COMMON-999 | 500 | 내부 오류(의존 서비스 설정 오류·응답 계약 불일치 포함. 다시 시도해도 같음) |
| AUTH-001 | 401 | 로그인 실패 |
| AUTH-002 | 403 | 비활성 계정 |
| AUTH-003 | 401 | 인증 필요 |
| AUTH-004 | 401 | 유효하지 않은 토큰 |
| AUTH-005 | 401 | 만료된 토큰 |
| AUTH-006 | 409 | 로그인 ID 중복 |

[공통 오류](../../backend/common/src/main/java/com/woncoin/common/exception/CommonErrorCode.java) · [인증 오류](../../backend/common/src/main/java/com/woncoin/common/security/AuthErrorCode.java)

COMMON-005는 Issuer 계약 동의(CEO-011)·계약 거절(CEO-040)과 분배 지급 요청(CEO-024)이 보내기 전 Broker 확인에서 상태·버전이 다를 때 쓴다.

Broker 편지 수신(`POST /api/v1/internal/broker/events`)은 서비스 토큰이 없거나 틀리면 401 AUTH-003, 봉투·내용 형식 오류나 모르는 eventType이면 400 COMMON-001(inbox에 기록하지 않음), 처리 중 DB 오류는 500 COMMON-999(inbox도 롤백)다. 새 오류 코드는 없다.

## v2 업무·세션 API 설계

이 절의 세션 인증 오류 코드는 Broker #174의 갱신 계약에 적용하지 않는다.

Broker SEC-031에서 기준 시각에 사용할 대사 완료 스냅샷이 없으면 현재 API는 `409 COMMON-005`를 반환한다. `DIST-001`은 아래 v2 설계 코드로 남겨 두며 현재 SEC-031에는 적용하지 않는다.

원본 `04_ERROR_CODE.pdf`의 오류 계약이다. HTTP 오류는 `application/problem+json`의 `type`, `title`, `status`, `detail`, `instance`, `code`로 표현한다. 동일 멱등 키와 동일 본문에는 이전 결과를 반환한다. 응답에서 민감한 RPC 상세와 개인정보를 제거하고, 인증 오류로 계정 존재 여부를 노출하지 않는다.

| 코드 | HTTP 또는 처리 시점 | 의미 |
|---|---|---|
| COMMON-001 | 400 | 입력 형식 또는 필수값 오류 |
| COMMON-002 | 401 | 인증 실패 |
| COMMON-003 | 403 | 권한 부족 |
| COMMON-004 | 404 | 리소스 없음 |
| COMMON-005 | 409 | 상태 또는 버전 충돌 |
| COMMON-006 | 409 | 멱등 키 본문 충돌 |
| COMMON-007 | 422 | 업무 조건 미충족 |
| COMMON-008 | 500 | 내부 오류 |
| COMMON-009 | 503 | 일시 장애 |
| AUTH-001 | 409 | 로그인 ID 중복 |
| AUTH-002 | 401 | 로그인 실패 |
| AUTH-003 | 403 | 계정 비활성 |
| AUTH-004 | 403 | CSRF 검증 실패 |
| AUTH-005 | 429 | 로그인 시도 제한 |
| OFFER-001 | 422 | 모집 또는 납입 기준 미달 |
| OFFER-002 | 409 | 청약 기간 아님 |
| OFFER-003 | 422 | 청약 한도 초과 |
| OFFER-004 | 422 | 설명서 버전 불일치 |
| BC-001 | 503 | RPC 연결 실패 |
| BC-002 | 503 | 체인 ID 불일치 |
| BC-003 | 503 | 가스 부족 |
| BC-004 | ASYNC | 트랜잭션 revert |
| BC-005 | ASYNC | 결과 불명 |
| BC-006 | ASYNC | 이벤트 불일치 |
| BC-007 | ASYNC | DB 반영 실패 |
| BC-008 | ASYNC | 잔고 대사 불일치 |
| TOKEN-001 | 409 | 이미 등록된 컨트랙트 |
| TOKEN-002 | 422 | 컨트랙트 검증 실패 |
| TOKEN-003 | 422 | 권한 불일치 |
| IDENTITY-001 | 422 | 데모 주소 미등록 |
| IDENTITY-002 | 422 | 거래 자격 미충족 |
| IDENTITY-003 | 422 | 주소 동결 |
| IDENTITY-004 | 422 | 유효 Claim 없음 |
| IDENTITY-005 | 422 | 계좌의 데모 키스토어와 요청 주소 불일치 |
| ISSUE-001 | 422 | 발행 조건 미충족 |
| ISSUE-002 | 422 | 전자등록 승인 수량 불일치 |
| ISSUE-003 | 422 | 발행 해시 불일치 |
| ISSUE-004 | 409 | 이미 발행된 종목 |
| ISSUE-005 | 422 | Owner 승인 검증 실패 |
| REDEEM-001 | 409 | 미결 체결 존재 |
| REDEEM-002 | 409 | 미완료 지급 존재 |
| REDEEM-003 | 422 | 소각 명세 불일치 |
| TRADE-001 | 409 | 체결 ID 본문 불일치 |
| TRADE-002 | 422 | 매도 가능 수량 부족 |
| TRADE-003 | 422 | 매수 가능 금액 부족 |
| TRADE-004 | 409 | 거래 정지 |
| TRADE-005 | 422 | Allowance 부족 |
| TRADE-006 | 422 | 주문 잔량 초과 |
| TRADE-007 | 422 | 주문 종목 불일치 |
| TRADE-008 | 409 | 체결 예약 없음 |
| DIST-001 | 409 | 분배 기준 잔고 미확정 |

`ASYNC`는 작업 접수(202) 후 조회 응답(200)의 `failureCode`로 전달한다. BC-001~003도 접수 후 발생하면 같은 방식을 사용한다. BC-005는 기존 해시·작업 키·nonce로 전송 결과를 확인하고, 체인 성공 후 BC-007은 DB 반영만 재시도한다.
