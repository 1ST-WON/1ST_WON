# 화면 ↔ 요구사항 ID ↔ API ID 대응표 (v2 명세 기준)

웹 메뉴와 코드 주석의 `SEC-0xx`는 **요구사항정의서의 요구사항 ID**이고, 02_API_SPEC.md의 `SEC-0xx`는 **API ID**다.
접두사만 같은 별개의 번호 체계라서 서로 바꾸면 안 된다. API 명세의 "처리/요구사항 근거" 열이 각 API가 따르는 요구사항 ID를 가리킨다.

- 요구사항 ID: 메뉴(`portal/data.ts`)와 기능 주석에 쓴다. 예: 토큰 발행 관리 = 요구사항 SEC-018
- API ID: 연동 계층과 화면의 호출 설명에 쓴다. 코드 주석에는 헷갈리지 않게 "API SEC-019"처럼 `API`를 붙인다.

| 화면 | 경로 | 요구사항 ID | API ID (v2) |
|---|---|---|---|
| 기업 등록 승인 | /companies | SEC-003 | SEC-001, 002 |
| 사업 심사 관리 | /applications | SEC-006·008 | SEC-003, 004, 005, 006, 007 |
| 발행 신청 관리 | /issuance-requests | SEC-009 | SEC-008, 009 |
| 투자계약 관리 | /contracts | SEC-010 | SEC-010 |
| 발행·공모 조건 관리 | /products | SEC-011 | SEC-011 |
| 증권신고 관리 | /filings | SEC-012 | SEC-012 |
| 공모상품 공개 관리 | /offerings | SEC-013 | SEC-013 |
| 청약 현황 및 마감 관리 | /subscriptions | SEC-014 | SEC-014 |
| 배정 관리 | /allocations | SEC-014 | SEC-015, 056 |
| 납입·환불 관리 | /payment-refunds | SEC-016 | SEC-016, 057 |
| 전자등록 관리 | /registrations | SEC-017 | SEC-017, 018, 058 |
| 토큰 발행 관리 | /token-issuance | SEC-018 | SEC-019, 020, 021, 054 (Owner 승인 = 021) |
| 조달금 지급 관리 | /payouts | SEC-019 | SEC-022 |
| 거래지원 및 종목 관리 | /listings | SEC-021 | SEC-050, 051, 023(거래 개시), 046·047(제한·해제), 045(주소별 동결, 쓰기 비활성) |
| 주문·체결 관리 | /orders | SEC-022 | SEC-024, 025, 026 |
| 거래대금·수수료 결제 관리 | /trade-payments | SEC-023 | SEC-027 |
| 권리이전 및 거래 대사 | /rights-transfers | SEC-024 | SEC-027, 028, 029 |
| 발행증권 및 권리자 관리 | /securities | SEC-025 | SEC-050, 051, 028, 029, 052, 053 |
| 사업 실적 및 분배금 산정 | /performances | SEC-027 | SEC-030, 031, 059, 060 |
| 분배금 지급 관리 | /distribution-payouts | SEC-028 | SEC-032, 033 |
| 이익분배 정산 내역 | /distribution-settlements | SEC-029 | SEC-033 |
| 사업 종료 및 권리 소멸 관리 | /closures | SEC-030 | SEC-034, 035, 036 (Owner 승인 = 036), 055 |
| 원장 실패·불일치 및 재처리 관리 | /ledger-issues | SEC-031 | SEC-037, 038 |
| 종목·컨트랙트 등록 | /chain-securities | (요구사항 ID 없음, API 기준 신설) | SEC-042, 043, 050, 051, 052 |
| 투자자 검증·지갑·신원 | /investor-onboarding | (요구사항 ID 없음, API 기준 신설) | SEC-044, 048, 049, 053 |
| 체인 작업 이력 | /chain-operations | (요구사항 ID 없음, API 기준 신설) | BC-010, 011 |

## #174 전환 기준

위 표는 화면과 명세의 대응 관계다. 기업 등록 목록·승인·반려, 주문 목록·상세, 종목·컨트랙트 등록은 8082를 호출한다. 실적 심사·분배금 지급 등 나머지 모의 화면은 기존 메뉴와 동작을 유지하며 브라우저 메모리에서 실행한다. 공통 인증은 [#174의 Broker 토큰 갱신 계약](../../../infra/specs/02_API_SPEC.md#broker-토큰-갱신-전환-174)을 따른다.

## 화면이 아직 없는 API

없음(조회 전용 SEC-056~060은 기존 배정·납입·전자등록·사업 실적 화면이 같은 내용을 보여 주며, 연동 때 각 화면의 데이터 출처만 바꾼다).
