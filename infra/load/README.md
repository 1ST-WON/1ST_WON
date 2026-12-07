# 청약 부하 테스트 (#223)

청약 시작 직후 투자자 앱(MTS)에 몰리는 부하를 k6로 재현한다. 범위는 로그인(setup) → 공모 목록·상세(MTS-003·004) → 투자설명서 확인(MTS-005) → 청약 신청(MTS-006) → 내 청약 조회(MTS-007)이고, 주문·체결과 체인은 뺀다.

**부하 시드는 운영 DB에 넣지 않는다.** 로컬은 부하 전용 Compose 프로젝트(`woncoin-load223`)와 볼륨, 포트(기본 55223)를 따로 써서 개발 DB와 섞이지 않는다.

## 파일

| 파일 | 내용 |
| --- | --- |
| `seed/load.sql` | 시드 실행 순서. staff01 해시를 `\gset`으로 재사용하고 MTS 계정 → Broker 계정 순으로 접속한다 |
| `seed/load_mts.sql` | `mts.users`·`mts.investors` (`load223_00001`…) |
| `seed/load_broker.sql` | 기관 `LOAD223`, 투자자·ACTIVE 계좌·예수금, 심사·발행 신청·`[LOAD223]` 공모 |
| `seed/open_offering.sql` | 부하 공모의 청약 기간만 다시 연다 |
| `seed/verify.sql` | 부하 후 정합성 확인. 불일치가 있으면 0이 아닌 코드로 끝난다 |
| `seed/observe.sql` | `pg_stat_activity`를 계정·상태·대기 종류별로 센다 |
| `seed/clean.sql` | 보조 정리(마이그레이션 계정, FK 역순 DELETE) |
| `k6/subscription.js` | 시나리오 `baseline`·`ramp` |
| `../docker-compose.load.yml` | 위 SQL을 계정별로 실행하는 psql 컨테이너. 배포 명령은 읽지 않는다 |
| `../../scripts/load.mjs` | 아래 pnpm 명령의 구현 |

## 준비

- 루트 `.env`에 `JWT_SECRET`과 `MTS_BROKER_SERVICE_TOKEN`(32자 이상, 보이는 ASCII)이 있어야 한다. 서비스 토큰이 없으면 MTS가 Broker를 부르지 못해 모든 청약이 503이 된다. 값은 공유하지 않는다.
- Docker Desktop. k6는 `grafana/k6:1.7.1` 이미지로 돌린다(설치 불필요).

## 실행 순서 (로컬)

```sh
pnpm db:load:up                      # 부하 전용 Postgres 기동 → 마이그레이션 → staff01 직원 시드
pnpm db:load:seed users=1000         # 투자자 1000명 + [LOAD223] 공모(기본 6시간 청약 기간)
pnpm load:be:broker                  # 터미널 1: Broker를 부하 DB(55223)로 실행
pnpm load:be:mts                     # 터미널 2: MTS를 부하 DB로 실행
pnpm load:k6 scenario=baseline       # 기준 부하
pnpm db:load:verify                  # 정합성 확인. PASS여야 한다
pnpm load:k6 scenario=ramp           # 한계 탐색
pnpm db:load:verify
pnpm db:load:down                    # 기본 정리: 부하 전용 컨테이너·볼륨 삭제
```

- 청약 기간이 지났으면 `pnpm db:load:open hours=6`으로 다시 연다.
- 부하 중 DB 대기를 보려면 다른 터미널에서 `pnpm db:load:observe interval=2 count=150`(2초마다 150회)을 실행한다.
- 시드는 여러 번 실행해도 된다. 이미 있는 행은 건너뛰고, 예수금은 예약 중인 증거금과 어긋나지 않도록 덮어쓰지 않는다. 회원을 늘리려면 `users`만 키워 다시 실행한다.
- 포트·프로젝트 이름은 `LOAD_DB_PORT`, `LOAD_COMPOSE_PROJECT` 환경 변수로 바꿀 수 있다.

### 명령 인자

| 명령 | 인자 (기본값) |
| --- | --- |
| `db:load:seed` | `users=1000` (1~99999), `cash=30000000` (계좌당 확정 예수금, 원), `hours=6`, `allow_existing=1` (AWS 절차에서만) |
| `db:load:open` | `hours=6` |
| `db:load:observe` | `interval=2` (초), `count=1` (반복 횟수) |
| `load:k6` | `scenario=baseline\|ramp`, `baseUrl=http://host.docker.internal:8083`, `users`(baseline 300, ramp 1000), `pdf=true`, `think=false`, `quantity=1`, `stage=2m`, `rates=2,5,10,20,40,80`, `maxVus=1000` |

- `baseUrl`은 경로 접두어까지 넣는다. MTS 직접 접속은 `http://host.docker.internal:8083`, nginx·ALB 경유는 `https://<ALB 주소>/mts`. 스크립트가 뒤에 `/api/v1/...`를 붙인다.
- Docker Desktop에서는 `host.docker.internal`로 호스트의 MTS에 닿는다. 안 되면 MTS를 컨테이너로 띄우고 같은 네트워크 이름(`mts:8083`)을 쓴다.
- 결과 요약 JSON은 `infra/load/results/`(git 제외)에 남는다.
- `pdf=true`이면 투자설명서 PDF 다운로드를 넣는다. 부하 시드에는 신고·PDF 객체가 없어서 별도로 준비해야 한다(Broker 공모 문서 저장소, 신고 승인 행).

## 시나리오

- **setup**: `load223_00001`부터 `users`명을 20명씩 묶어 로그인하고(비밀번호는 staff01과 같은 `password1`), 계좌가 ACTIVE·청약 가능인지 확인한 뒤 청약 기간 안의 `[LOAD223]` 공모를 찾는다. 하나라도 실패하면 본 시나리오를 시작하지 않는다.
- **반복 1회**: 목록 → 상세(투자설명서 버전 확보) → (PDF) → MTS-005 → MTS-006(수량 `quantity`) → MTS-007(방금 청약이 보이는지). 단계 사이에 1~3초 쉰다(`think=false`로 끈다).
- **baseline**: VU 300, 반복 300(`shared-iterations`, 최대 5분). 모두 동시에 시작해 청약 시작 직후 몰림을 재현한다. 반복마다 다른 투자자를 쓴다.
- **ramp**: 초당 반복 수를 `rates` 단계로 올린다(`ramping-arrival-rate`, 단계마다 5초 상승 + `stage` 유지). 투자자는 반복 번호로 돌려 쓴다. 투자자 한도 3,000좌·예수금 3천만 원이면 수량 1로 3,000번까지 청약할 수 있다.
- 로그인은 본 시나리오에서 뺐다. BCrypt 해시와 그동안 붙잡는 DB 연결이 결과를 지배하기 때문이다. 토큰(1시간)이 만료되어 401을 받으면 그 VU만 다시 로그인하고 한 번 재시도한다(`relogin` 지표).
- 모든 요청에 `X-Request-Id: k6-<VU>-<반복>`을 붙인다. MTS·Broker 로그의 `requestId`로 같은 반복을 찾는다.

### 응답 분류

| 분류 | 응답 | k6 처리 |
| --- | --- | --- |
| 성공 | MTS-005 201(`eligible=true`), MTS-006 201 | `subscription_ok` |
| 정상 거절 | 409 OFFER-002, 422 OFFER-003·OFFER-004·COMMON-007, 403 COMMON-003, MTS-005 `eligible=false`의 `reasonCodes` | 오류율에서 빼고 `subscription_rejected{step,code}`로 센다. 정상 시드에서는 0건이어야 하며 1건이라도 나오면 check `정상 거절 없음`이 실패한다 |
| 오류 | 그 밖의 4xx(COMMON-006 등), 5xx, 연결 실패 | `http_req_failed`, `subscription_error{step,status,code}` |

MTS는 Broker 응답을 5초까지만 기다린다. 503이어도 Broker는 청약을 커밋했을 수 있어서, 503이면 **같은 멱등 키로 최대 2회 다시 요청**해 결과를 확정한다. 다시 요청해 201을 받으면 `apply_503_then_success`, 끝까지 503이면 `unresolved_503`으로 센다. 첫 503은 오류율에 남긴다. 같은 키로 다시 보내므로 청약이 두 번 생기지 않아야 하며, 이것은 `db:load:verify`의 3~5번 항목으로 확인한다.

## 기대 결과

**baseline** (`users=300`, 정상 시드, 로컬 1대) — 아래가 모두 ✓이고 종료 코드 0:

| 항목 | 기준 |
| --- | --- |
| `subscription_ok` | 300 이상 (5분 안에 300명 청약 완료) |
| `subscription_rejected`, `subscription_error`, `unresolved_503` | 0 |
| `http_req_failed{flow:main}` | 1% 미만 |
| `http_req_duration{step:apply}` | p95 < 1초, p99 < 2초 |
| `http_req_duration{step:ack}` | p95 < 1초 |
| `http_req_duration{step:list\|detail\|mine}` | p95 < 500ms |
| `checks` | 100% |

**ramp** — 끝까지 돌거나, 아래 조건으로 중단(종료 코드 99)되면 그 직전 단계가 한계다. 중단 시각과 `rates`를 함께 기록한다.

| 항목 | 기준 |
| --- | --- |
| `http_req_failed{flow:main}` | 5% 이상이면 중단(30초 유예) |
| `http_req_duration{step:apply}` | p95 3초 이상이면 중단, p99 < 5초 |
| `subscription_rejected`, `subscription_error`, `unresolved_503` | 0 |

`dropped_iterations`가 크면 서버보다 k6 VU가 모자란 것이다. `maxVus`를 올려 다시 돌린다.

**정합성 (`pnpm db:load:verify`)** — 다섯 항목 모두 0건이고 `PASS: 정합성 불일치 0건`:

1. 투자자별 `reserved_amount` = 그 계좌의 VALID 청약 증거금 합계
2. `confirmed_amount >= reserved_amount`
3. 멱등 기록 없는 청약 없음
4. 한 청약을 두 멱등 기록이 가리키지 않음
5. 청약 없이 남은 멱등 기록(응답 미저장 포함) 없음

3~5가 함께 0이면 멱등 키와 청약이 1:1이라, 같은 멱등 키로 청약이 2건 생기지 않았다는 뜻이다. 함께 나오는 `subscriptions` 수가 k6 `subscription_ok` 누계와 같은지도 본다(스모크·재실행분 포함 누계).

## 병목 관측

이번 PR에서는 `spring.jpa.open-in-view`(기본 켜짐)와 연결 풀(Hikari 기본 10개)을 바꾸지 않는다. 개선 전 숫자를 먼저 재기 위해서다. 외부에 열린 actuator는 health뿐이라 아래 방법으로 본다.

`pnpm db:load:observe interval=2 count=150` 출력 읽는 법:

| 보이는 것 | 뜻 |
| --- | --- |
| 계정별 세션 합계가 10에 붙어 있음 | 그 서비스의 연결 풀을 다 쓰고 있다. 이때 응답 시간이 늘면 풀 대기가 병목이다 |
| `mts_user`의 `idle in transaction` + `Client/ClientRead`가 많고 `max_xact_sec`이 큼 | MTS가 트랜잭션·연결을 쥔 채 DB 밖 일을 하고 있다. 로그인 BCrypt, 또는 open-in-view로 Broker 응답을 기다리는 동안 연결을 쥐는 경우 |
| `broker_user`의 `active` + `Lock`(`tuple`, `transactionid`) | 같은 행 잠금 대기. 투자자 행 `FOR UPDATE`, 공모 행 `FOR SHARE` |
| `LWLock`의 `MultiXact*` | 같은 공모 행에 공유 잠금이 몰림 |
| `IO/WalSync`가 자주 보임 | 커밋 디스크 쓰기 대기 |

함께 확인한다:

- 응답: k6 `{step:...}`별 p95와 503 수. MTS는 청약 경로의 503을 로그에 남기지 않으므로 k6 수치가 기준이다.
- 자원: `docker stats`, 활동 모니터에서 두 Java 프로세스의 CPU.
- 우편함·워커가 밀리는지: 청약 경로는 우편함을 쓰지 않지만 Broker 백그라운드 작업이 같은 연결 풀을 쓴다. `pnpm db:load:observe`와 같은 관리자 계정으로 아래를 본다.

```sql
SELECT status, count(*), min(created_at) FROM broker.integration_outboxes GROUP BY status;
SELECT name, lock_until, locked_at, locked_by FROM broker.shedlock ORDER BY name;
SELECT locktype, mode, granted, count(*) FROM pg_locks WHERE NOT granted GROUP BY 1, 2, 3;
```

- 로그: `SHEDLOCK_LOG_LEVEL=debug`로 잠금을 못 잡아 건너뛴 작업을 본다. MTS의 `Broker 공모 조회 일시 장애` warn 로그는 목록·상세 경로의 Broker 장애다.

## 정리

- **기본**: `pnpm db:load:down` — 부하 전용 컨테이너·네트워크·볼륨을 통째로 지운다. 개발 DB(`.env`의 프로젝트·볼륨)에는 손대지 않는다. 다른 터미널에서 `db:load:observe`가 돌고 있으면 끝난 뒤에 실행한다.
- **보조**: `pnpm db:load:clean` — 볼륨을 지울 수 없을 때 마이그레이션 계정으로 부하 행만 FK 역순으로 지운다. 범위는 `load223_` 회원, 기관 `LOAD223` 계좌, `[LOAD223]` 공모와 그 멱등 기록이다. 부하 데이터를 참조하는 다른 업무 행(배정·납입 등)이 생겼으면 FK 오류로 전체가 롤백된다. 이때는 지우지 말고 스냅샷 복원을 쓴다.

## AWS에서 실행

> ⚠️ **운영 데이터가 있는 DB에 정리 계획 없이 부하 시드를 넣지 않는다.** 부하 회원·공모는 모든 MTS 사용자 목록에 보이고, 장부 기록 없이 넣은 예수금은 대사 결과를 어긋나게 한다. 시드는 `load223_`가 아닌 MTS 회원이 있으면 멈추며, 아래 절차를 따를 때만 `allow_existing=1`로 통과시킨다.

1. 시연·운영 사용자에게 점검 시간을 알리고, 그동안 화면 접속을 막는다.
2. **RDS 스냅샷을 만든다.** 완료(`available`)까지 기다린다.
3. 관리 네트워크(배스천 등)에서 psql로 RDS에 접속해 시드를 넣는다. `infra/load/seed`에서 Broker 앱 계정으로 `psql -v ON_ERROR_STOP=1 -v users=1000 -v allow_existing=1 -f load.sql` (환경 변수 `PGHOST`·`PGDATABASE`·`PGUSER`·`PGPASSWORD`·`MTS_DB_USER`·`MTS_DB_PASSWORD`). staff01이 없는 DB면 시드는 멈춘다. 이 경우 운영 직원 계정 해시를 쓰지 말고 실험을 중단한다.
4. 같은 리전 EC2에서 k6를 돌린다: `pnpm load:k6 scenario=baseline baseUrl=https://<Public ALB 주소>/mts`.
5. `verify.sql`(Broker 계정)로 정합성을 확인하고, `observe.sql`은 `pg_monitor` 권한 계정으로 본다.
6. **스냅샷으로 복원한다.** 복원한 인스턴스로 서비스 연결 주소를 돌리고, 부하 데이터가 들어간 인스턴스는 결과 확인 후 삭제한다. `clean.sql`은 복원이 불가능할 때만 쓴다.
