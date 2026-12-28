# 검수·심사 로컬 시연 시드

전용 로컬 DB `won_showcase_local`에 검수용 32건과 심사용 32건을 만든다. 기존 `infra/seed/demo`의 WO101·WO202·WO404 시드는 별도 흐름으로 남겨둔다.

| 묶음             | Broker    | MTS       | 사장님           |
| ---------------- | --------- | --------- | ---------------- |
| 검수 `rehearsal` | `test01`  | `user01`  | `issuer_test01`  |
| 심사 `judging`   | `staff01` | `woori01` | `issuer_staff01` |

웹 비밀번호는 시드 실행 시 숨김 입력한다. MTS 개인 계좌마다 4,000만 원과 청약·거래 권한을 준비한다. 첫 시연 전에 각 MTS 계정으로 로그인해 계좌 PIN 4자리를 등록한다. PIN은 앱에서 계좌 ID와 실행 환경의 서명 키에 맞춰 저장한다. 나머지 발행 좌수는 묶음별 보관 계좌에 둔다. 두 묶음의 프로젝트·공모·증권·회차·개인 계좌가 독립적이다. 로컬 시연 DB의 사업 심사 목록은 아직 결정이 접수되지 않은 심사 대기 상태만 보여준다. `test01`에는 검수 건, `staff01`에는 심사 건이 표시된다. 다른 메뉴의 조회에는 각 서비스 정책이 적용되므로 나머지 단계에는 자기 묶음 링크를 사용한다. 사업 심사 목록에서는 단계별 사업 프로필과 [검수]·[심사] 표시로 구분한다. 계약 이후에는 공모·거래 종목 이름을 그대로 사용한다.

## 실행

저장소 루트에서 시작한다. 아래 예시는 로컬 Docker Compose 프로젝트명과 PostgreSQL 포트를 따로 지정하므로 기존 개발 DB와 같이 실행할 수 있다.

```bash
export COMPOSE_PROJECT_NAME=wonshowcase DB_NAME=won_showcase_local DB_PORT=55440
pnpm infra:up
pnpm db:migrate
python3 infra/seed/showcase/build_media.py /tmp/1st-won-showcase-media
bash infra/seed/showcase/seed_local.sh /tmp/1st-won-showcase-media
```

비밀번호 해시는 `htpasswd`로 만들고 PDF 생성에는 ReportLab을 사용한다. 생성된 미디어 묶음이 있으면 생성 명령 대신 압축 해제한 디렉터리를 `seed_local.sh`에 전달할 수 있다. 요청한 시연 로그인 비밀번호를 입력한다. 시드는 전용 DB 이름이나 계정이 맞지 않으면 중단한다. 재실행 시 기존 시연 데이터를 덮어쓰지 않는다. WAS 로컬 실행에는 `DB_NAME=won_showcase_local DB_PORT=55440`를 전달한다.

### 파일과 화면

- 묶음·단계별 기업 이름은 `frontend/mts/src/features/offering/mocks/showcase-companies.tsv`에서 관리한다.
- 단계별 사업 이름, 사업 개요, 자금 사용 계획은 `project_profiles.tsv`에서 관리한다.
- 원본 상품 카탈로그는 `frontend/mts/src/features/offering/mocks/showcase.tsv`다. 제목, 사업 소개, 자금 사용, 수익 구조, 투자 위험, 원화·좌수 조건, 대표 사진이 상품별로 들어 있다.
- Issuer 버킷에는 `demo/showcase/{rehearsal,judging}/WO*/stage-1/business-plan-v4.pdf`를 업로드한다. 묶음마다 기업이 다르며, SQL의 SHA-256은 각 파일에 맞춰 생성된다.
- Broker 버킷에는 상품 폴더의 `stage-2`, `stage-3`, `stage-4` 안에 있는 `filing-v3.pdf`와 `disclosure-v3.pdf`를 **ZIP의 전체 객체 키** 그대로 올린다. 같은 문서를 사용하더라도 공시 테이블의 객체 키는 각 단계에서 고유해야 한다.
- 로컬은 MinIO에 넣고, MTS 사진은 Vite의 기존 `public/images`에서 제공한다. ZIP의 `cover.jpg`는 해당 상품 사진을 확인할 수 있는 사본이다. 일부 신상품은 같은 분야의 기존 대표 사진을 예시로 재사용한다.
- 제출 PDF는 가상 시연 자료다. 단계 1의 AI 분석에는 Broker의 AI 설정과 Broker → Issuer 내부 연동이 필요하다. 현재 Agent는 파일을 분석하는 대신 사업 개요·자금 용도·사업비·증빙 종류를 평가에 사용한다.

### 체험 순서

| 단계 | 시작 상태                                                       | 화면에서 확인                                                                                     |
| ---- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| 1    | Issuer `SUBMITTED`, Broker `RECEIVED`, 사업계획서 PDF 1개        | 사장님 사업 목록에서 신청 상태 확인 → Broker 신청 심사에서 제출 서류의 PDF 보기와 AI 위험도 진단                           |
| 2    | 계약 동의 완료, 신고 승인, 투자설명서 등록, `FILING_APPROVED`   | Broker **청약 시작** → MTS **실제 공모 보기** 또는 같은 공모의 상세 링크 → 투자설명서 열기 → 청약 |
| 3    | 거래 `OPEN`, 보유 좌수와 예수금 준비                            | MTS 종목 화면에서 매수·매도 주문 후 예약 확인                                                     |
| 4    | 사업 완료, 거래 `CLOSED`, 분배 금액 확정, 지급 요청 `REQUESTED` | Broker **지급 실행** → MTS 분배 내역 및 예수금 확인                                               |

미디어 묶음의 `cases.tsv`에 묶음별 32건의 진입 경로가 들어 있다. 심사위원 여러 명이 같은 로그인으로 체험할 때는 각자 다른 상품 코드를 선택한다. 4번은 모의 지급이고 3번은 주문 예약까지가 시연 범위다. 공모 종료 시각은 시드 적용 시점부터 7일 후다.
