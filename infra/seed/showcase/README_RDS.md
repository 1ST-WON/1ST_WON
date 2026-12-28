# RDS 시연 데이터 적용

검수·심사에 각각 사업 심사 8건, 청약 8건, 매수·매도 예약 8건, 분배 8건을 준비한다. 심사용 사업명에는 별도 머리말을 붙이지 않고, 검수용에는 `[검수]`를 표시한다.

| 용도 | Broker | MTS | Issuer |
| --- | --- | --- | --- |
| 검수 | `test01` | `user01` | `issuer_test01` |
| 심사 | `staff01` | `woori01` | `issuer_staff01` |

비밀번호 입력 창에 기존 로컬 시연용 로그인 비밀번호를 입력한다. DB 접속 시에는 별도로 RDS 관리자 비밀번호를 입력한다. 시연 계정으로 MTS에 처음 로그인한 뒤 계좌 PIN을 등록한다. `cases.tsv`에서 묶음·단계별 화면 경로를 확인한다. 단계 2는 Broker에서 **청약 시작**을 누른 뒤 MTS에 공개된다. 시드 적용 7일 뒤 모집 기간이 끝난다. 여러 사람이 시험할 때는 상품 코드를 나눠 사용한다.

## 적용 순서

1. RDS `woncoin`에 배포 브랜치의 Flyway 마이그레이션을 먼저 적용한다. Broker에는 이 브랜치의 시연 사업 목록 필터와 PDF 열람 API가 포함된 이미지를 배포한다. 두 시연 계정의 목록은 `SHOWCASE-V1` 설치 후 각자의 대기 건만 표시한다. MTS에는 상품별 상세 콘텐츠가 포함된 프런트 이미지를 배포한다.
2. 아래 명령은 AWS CLI v2와 기존 브라우저 로그인 세션이 있는 Mac에서 실행한다. `/path/to/package`는 ZIP을 푼 디렉터리다. 버킷은 배포 컨테이너에서 사용하는 이름을 입력한다. 업로드 사용자는 해당 키의 PutObject 및 재시도 확인용 GetObject 권한을 사용한다. Issuer·Broker WAS의 역할에는 각 버킷의 읽기 권한과 S3에 도달하는 네트워크 경로가 필요하다.

   ```bash
   cd /path/to/package
   export ISSUER_STORAGE_BUCKET='실제-Issuer-버킷명'
   export BROKER_STORAGE_BUCKET='실제-Broker-버킷명'
   bash upload_rds_media.sh .
   ```

   Issuer에는 사업계획서 16개, Broker에는 신고서·투자설명서 96개가 올라간다. PDF는 패키지에서도 직접 열 수 있다. RDS에는 객체 키와 사업계획서의 체크섬을 저장하고, 배포된 앱은 파일 저장소에서 PDF를 읽는다. 사진은 MTS 프런트 이미지에서 제공한다. ZIP의 `cover.jpg`는 상품별 매칭 확인용이다. 업로드 경로의 기존 PDF는 덮어쓰지 않는다. 같은 키에 동일한 파일이 이미 있을 때만 계속 진행한다.
3. 압축을 푼 패키지를 RDS에 접속 가능한 Issuer WAS A로 전송한다. WAS SSH에서 `psql`, `htpasswd`와 RDS CA 번들을 준비한 뒤 실행한다. `--check`는 전체 삽입을 실행해 제약과 권한을 확인한 뒤 롤백한다. PostgreSQL 시퀀스 번호는 건너뛸 수 있다.

   ```bash
   cd ~/1st-won-showcase-rds
   export PGHOST='RDS-엔드포인트-DNS'
   export PGUSER='woncoin_admin'
   export PGSSLROOTCERT='/etc/1st-won/rds-ca.pem'
   bash seed_rds.sh --check .
   bash seed_rds.sh --apply .
   ```

4. 결과에서 두 묶음 각각 4단계에 8건씩 표시되는지 확인한다. 적용은 단일 트랜잭션으로 진행하며 이미 같은 시연 계정이나 사업 ID가 존재하면 중단한다. 이 경우 적용을 반복하거나 계정을 삭제하기 전에 기존 데이터와 연결된 주문·청약·분배 내역을 확인한다.

시연 주문은 예약까지, 분배는 모의 원화 지급까지다. 패키지는 컨트랙트 트랜잭션을 보내지 않는다. 심사 단계에서 AI 진단도 체험하려면 배포된 Broker의 AI 설정이 필요하다.

## S3 없이 투자설명서 열람 및 청약 시연

S3를 연결할 수 없으면 PDF 업로드를 생략하고 시드를 적용한다. Mac의 저장소 루트에서 아래 명령을 실행한 뒤 기존 방식으로 공용 Nginx 이미지를 빌드한다. 복사된 PDF는 Git에서 제외되므로 다른 머신이나 CI에서 이미지를 빌드할 때는 그 환경에서 복사 명령을 다시 실행한다.

```bash
python3 infra/seed/showcase/copy_web_pdfs.py --broker-backend /path/to/1st-won-showcase-rds
```

복사 후 Broker JAR를 빌드하면 시연 공모 16건의 투자설명서가 JAR에 들어간다. Broker A/B 컨테이너에 `BROKER_SHOWCASE_PDFS_ENABLED=true`를 추가한다. 기존 MTS API를 통해 공개된 시연 공모의 등록 문서 경로와 버전이 일치할 때 해당 PDF가 제공된다. 투자 위험 확인, 설명서 확인 기록, 계좌 PIN 검증, 청약 접수는 기존 흐름을 따른다.

공용 Nginx 이미지는 Broker 제출 서류와 MTS 공시 화면의 정적 PDF 미리보기도 포함한다. 공개 정적 경로에는 시연 묶음의 가상 문서만 복사한다.

## 공개 시연 PIN

검수 계정 `user01`과 심사위원 계정 `woori01`은 모두 공개 시연 PIN `2468`을 사용한다. 이 번호는 모의 증권계좌 전용 공개 값이다.

기존에 다른 PIN을 등록했다면 Issuer WAS A에서 `reset_showcase_pins.sql`로 기존 등록 상태를 확인한다. 시드 실행 때 사용한 `PGHOST`, `PGUSER`, `PGSSLROOTCERT`를 사용한다. 이미 지정한 시연 번호로 인증되는 계정은 초기화할 필요가 없다.

```bash
PGSSLMODE=verify-full psql -X -W -d woncoin -f "$HOME/reset_showcase_pins.sql"
```

두 계정의 기존 등록을 없애고 다시 등록하려면 같은 명령에 `-v reset_demo_pins=true`를 추가한다. 이 작업은 검수·심사 시연 계정 두 개의 현재 PIN과 PIN 재시도 기록을 삭제한다. 로그인 비밀번호, 청약, 잔고에는 손대지 않는다.

시연용 공용 WEB 이미지를 빌드할 때 기존 Bake 명령에 `--set mts.args.VITE_MTS_PUBLIC_SHOWCASE_PINS=true`를 추가한다. 화면은 두 시연 계좌에만 각각의 공개 PIN을 표시한다. 시연 계정으로 로그인한 뒤 청약 3/3에서 **시연 PIN 등록**을 누르면 미등록 계좌에 해당 숫자를 등록한다. 이후 표시된 PIN으로 인증한다.

시연자가 직접 등록할 필요가 없도록, 시연 담당자는 Mac의 저장소 루트에서 배포된 MTS에 대해 아래 명령을 실행할 수 있다. 로그인 비밀번호는 계정별로 터미널에 숨겨서 입력한다. 스크립트는 두 시연 계정의 계좌 ID를 확인한 다음 PIN이 미등록이면 등록하고, 마지막에 실제 검증 API에서 `2468`이 통과하는지 확인한다. S3나 새 프런트 이미지가 준비되기 전에도 MTS 백엔드에 연결되면 실행할 수 있다.

```bash
python3 infra/seed/showcase/register_showcase_pins.py --verify-only
```

`--verify-only`에서는 미등록 계좌를 알려주고 등록하지 않는다. 미등록 계좌를 2468로 등록하려면 해당 옵션을 빼고 실행한다. 이미 등록된 값이 달라 `PIN-003`이 나오면, 위의 초기화 SQL을 적용할지 확인한 뒤 다시 실행한다. 시연 전에 두 계정 모두 `PIN 확인 완료`가 출력되는지 확인한다.
