# WattON 공모 공개 대기 시드

로컬 Docker DB와 시연 전용 RDS에서 같은 SQL을 실행한다. 적용 대상에는 Flyway 스키마가 있어야 한다. 시드는 Broker의 심사·발행 신청·계약 동의·신고 승인·투자설명서 등록을 준비하고 공모를 `FILING_APPROVED`로 남긴다. 계정·예수금은 각 환경의 시연 계정을 사용한다.

## 실행

1. Broker가 읽는 로컬 MinIO 또는 시연용 S3 버킷에 **시연용 증권신고서와 투자설명서 PDF**를 서로 다른 키로 업로드한다.
2. 대상 DB 이름과 회차 키를 지정한다. 로컬과 시연 RDS에 같은 회차 키를 쓰면 같은 공모 ID가 생성된다. 객체 키는 각 환경의 Broker 버킷에 실제로 있는 키를 입력한다. 새 회차에는 새 PDF 키를 쓴다.
3. 저장소 루트에서 아래 명령을 실행한다. `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`는 대상 환경의 Broker DB 접속 설정을 사용한다. RDS는 DB 접속이 가능한 네트워크에서 같은 SQL을 실행한다.

```bash
PGOPTIONS="-c watton.target_database=${PGDATABASE} -c watton.round=demo-watton-01 -c watton.filing_key=demo/watton/01/filing.pdf -c watton.disclosure_key=demo/watton/01/disclosure.pdf" \
  psql -X -v ON_ERROR_STOP=1 -f infra/seed/demo/watton-publication-ready.sql
```

증권사에 기업명을 표시하려면 Issuer에 등록된 ㈜왓온의 회사 UUID를 `-c watton.company_id=<회사 UUID>`로 전달한다. Broker는 Issuer API에서 회사명을 조회하므로 해당 환경의 Issuer API 연동이 필요하다.

모집 시작은 시드 실행 1시간 전이고, 마감은 실행 후 2일이다. 마감 시각을 지정하려면 `PGOPTIONS`에 `-c watton.closes_at=2026-12-09T18:00:00+09:00` 형식으로 추가한다.

출력의 `offering_id`를 MTS 빌드 환경의 `VITE_MTS_WATTON_OFFERING_ID`에 지정한다. 로컬은 dev 환경에서 같은 값을 지정한다. 증권사 **공모상품 공개 관리**에서 해당 ID의 **청약 시작**을 누른 뒤 **MTS에서 청약해보기**로 이동한다.

같은 회차 키로 실행하면 기존 상태와 일정을 반환한다. 새로 공개부터 시연하려면 새 회차 키와 새 PDF 키를 사용한다. 시드는 청약·배정·납입 테이블에 쓰지 않는다.

## 심사 시연용 세 상품

`judge-issuer.sql`과 `judge-broker.sql`은 전용 로컬 DB `won_judge_demo`에만 적용한다. 기존 QA DB에서 작업 중인 서비스는 전용 DB로 전환해서 사용한다.

- Issuer용 SQL을 Issuer DB 계정으로 실행한다. Broker가 조회하는 세 회사와 프로젝트를 준비한다.
- Broker 버킷의 `demo/judge/WO101/`, `demo/judge/WO202/`, `demo/judge/WO404/` 각각에 `filing.pdf`와 `disclosure.pdf`를 준비한다.
- MTS 가입·계좌 개설 API로 처음 20명의 투자자 계좌를 준비하고 활성화되면 Broker용 SQL을 실행한다. WO202의 15,000좌는 20명에게 각 750좌, WO404의 10,000좌는 각 500좌로 맞춘다. 전용 DB에서 최초 MTS 사용자 ID 1–20을 사용한다.
- WO101은 공개 대기 상태로 남긴다. WO202는 거래용 보유 잔고를, WO404는 산정에 사용할 승인 보고서와 기준일 스냅샷을 준비한다. 발행 후 상태와 스냅샷은 시연 전용 데이터다.
- WO404는 보고서 ID `ad050000-0000-4000-8000-000000000404`와 종목 ID `ad020000-0000-4000-8000-000000000404`로 Broker 분배 산정 API를 실행한다. 기준일은 시드 실행 후 시각, 분배 대상 이익은 100,000,000원으로 산정한다. 산정 후 지급 금액을 확정하고 발행사 지급 요청을 준비한다. 시연은 Broker의 지급 실행에서 시작할 수 있다.
- MTS 개발 환경에 `VITE_MTS_JUDGE_DEMO=true`를 설정한다. Broker 공모 ID를 그대로 유지하면서 각 상품의 원본 상세를 표시한다.


### 심사 시연 순서

| 상품 | 시작 화면 | 확인할 결과 |
| --- | --- | --- |
| WO101 | [증권사 공개 상세](http://localhost:3002/offerings?id=ad010000-0000-4000-8000-000000000101) → 청약 시작 → MTS에서 청약해보기 | PDF 및 위험 확인 → 5좌 청약 접수 → 증거금 50,000원 예약 |
| WO202 | [증권사 공개 상세](http://localhost:3002/offerings?id=ad010000-0000-4000-8000-000000000202) → MTS에서 상품 보기 → 매수·매도 | 1좌 매수와 매도 접수 → 현금과 보유 좌수 예약 |
| WO404 | [증권사 분배금 지급 관리](http://localhost:3002/distribution-payouts) → 지급 실행 → [증권사 공개 상세](http://localhost:3002/offerings?id=ad010000-0000-4000-8000-000000000404) → MTS에서 상품 보기 → 분배 내역 확인 | 500좌 보유 투자자에게 지급된 2,000,000원 표시 |

증권사에는 로컬 직원 계정으로, MTS에는 별도의 시연 투자자 계정으로 로그인한다.

## RDS 검수용·심사용 묶음

동일한 배포 사이트와 전용 시연 RDS에서 `rehearsal`(검수용)과 `judging`(심사용)을 각 한 번씩 준비한다. 기존 데이터에는 손대지 않는다. 두 묶음의 회사·사업·공모·거래 종목·분배 회차 ID는 서로 다르며, 가이드의 다음 버튼도 같은 묶음의 ID를 사용한다.

1. Flyway를 적용하고, MTS에서 검수용 개인 계좌와 심사용 개인 계좌를 각각 개설·활성화한다. 새 개인 계좌는 초기 예수금과 주문·청약·보유 이력이 없는 상태여야 한다. 나머지 시연 보유량을 담을 별도의 활성 계좌도 준비한다. 이 계좌는 두 묶음이 공유할 수 있다. MTS 계좌 조회 API의 `accountId`를 사용한다.
2. Broker가 읽는 시연용 버킷의 `demo/tour/{rehearsal,judging}/{WO101,WO202,WO404}/`에 `filing.pdf`와 `disclosure.pdf`를 올린다. 같은 PDF 내용을 복제해도 각 경로의 객체 키는 달라야 한다.
3. 관리 네트워크에서 `PGHOST`, `PGPORT`, `PGDATABASE`를 시연 RDS로 지정하고 묶음별로 아래 두 파일을 실행한다. Issuer와 Broker에 해당하는 DB 역할로 실행하며, 접속 비밀번호는 현행 배포 설정에서 주입한다.

```bash
TOUR_BUNDLE=rehearsal # 심사용 실행에서는 judging
TOUR_BASE_OPTIONS="-c tour.target_database=$PGDATABASE -c tour.bundle=$TOUR_BUNDLE"
PGUSER="$ISSUER_DB_USER" PGOPTIONS="$TOUR_BASE_OPTIONS" \
  psql -X -v ON_ERROR_STOP=1 -f infra/seed/demo/rds-tour-issuer.sql

# 다음 세 값은 각각 해당 묶음의 개인 계좌 UUID, 보유량 보관 계좌 UUID, 활성 직원 로그인 ID다.
PGUSER="$BROKER_DB_USER" PGOPTIONS="$TOUR_BASE_OPTIONS -c tour.investor_account_id=$TOUR_INVESTOR_ACCOUNT_ID -c tour.reserve_account_id=$TOUR_RESERVE_ACCOUNT_ID -c tour.staff_login_id=$TOUR_STAFF_LOGIN_ID" \
  psql -X -v ON_ERROR_STOP=1 -f infra/seed/demo/rds-tour-broker.sql
```

- 모집 마감은 기본 실행 후 7일이다. 필요하면 Broker의 `PGOPTIONS`에 `-c tour.closes_at=2026-12-15T18:00:00+09:00`처럼 날짜와 시간대를 지정한다. 같은 묶음을 다시 실행해도 기존 상태·기한·예수금은 유지된다.
- Broker 시드 출력의 `guide_path`를 배포 도메인에 붙여 시작한다. WO101은 `청약 시작` 전, WO202는 매수·매도 가능, WO404는 `지급 실행` 전 상태로 준비한다. 한 명의 투자자가 4,000만 원 예수금, WO202 750좌, WO404 500좌를 가지고 시작한다. WO404의 개인 분배금은 200만 원이다.
- WO202·WO404의 기초 보유량과 WO404 기준일 잔고는 시연용으로 미리 준비한다. 이 흐름의 WO202 검수 범위는 매수·매도 접수와 예약까지다. 배포 환경의 신규 가입·계좌 활성화 절차는 [배포·운영 안내](../../OPERATIONS.md)를 따른다. 증권사의 지급 완료 화면에서 MTS로 이동하면 링크가 해당 묶음의 종목·분배 회차 ID를 전달한다.
