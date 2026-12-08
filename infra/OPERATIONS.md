# 배포·운영 안내

이슈 #188(ADR-95)에서 넣은 운영 기본기(헬스 체크, 구조화 로그, 정상 종료, 로그 크기 제한)의 사용법이다. 로컬 DB와 통합 배포 실행은 [README](README.md)를 따른다.

## 헬스 체크

| 대상 | 주소 | 용도 |
| --- | --- | --- |
| WAS (issuer 8081, broker 8082, mts 8083) | `GET /actuator/health/readiness` | Internal ALB 대상 그룹 헬스 체크 |
| WAS | `GET /actuator/health/liveness` | 프로세스 생존 확인(수동 점검용) |
| WAS | `GET /actuator/health` | DB 포함 전체 상태. ALB에는 쓰지 않는다 |
| WEB (nginx) | `GET /healthz` | Public ALB 대상 그룹 헬스 체크 |

- 인증 없이 200을 준다. readiness·liveness 본문은 `{"status":"UP"}`, `/actuator/health`는 그룹 이름이 붙은 `{"groups":["liveness","readiness"],"status":"UP"}`이다. 상세(components)는 보여 주지 않는다.
- 외부에 노출하는 actuator 엔드포인트는 health뿐이다. 다른 `/actuator/**` 경로는 토큰이 없으면 401, 있어도 403이다.
- readiness는 DB를 보지 않는다. RDS 예비 DB 전환(수십 초) 중 DB를 보면 모든 WAS가 비정상이 되는데, ALB는 대상이 전부 비정상이면 모든 대상으로 그대로 보내므로(fail-open) 얻는 것이 없고, ASG가 ELB 헬스 체크를 쓰면 정상 서버까지 교체된다.
- 종료 신호를 받으면 readiness가 바로 비정상이 된다.
- nginx는 `/{issuer,broker,mts}/api/`만 WAS로 넘기므로 `/actuator/**`는 외부에서 닿지 않는다. `/issuer/api/v1/internal`, `/broker/api/v1/internal`과 그 아래(서비스 간 내부 경로)는 대소문자와 관계없이, 경로 매개변수(`;x`)가 붙어도 nginx가 404로 막는다.

## AWS 배포 때 할 일

- WAS 포트 게시 주소: compose는 기본으로 `127.0.0.1`에만 게시한다. AWS에서는 `WAS_BIND_ADDRESS`를 EC2 사설 IP(또는 `0.0.0.0`)로 두고, WAS 보안 그룹은 Internal ALB 보안 그룹에서 오는 8081~8083 연결만 허용한다.
- Internal ALB 대상 그룹 헬스 체크 경로: `/actuator/health/readiness`, 포트는 각 WAS 포트.
- Public ALB 대상 그룹 헬스 체크 경로: `/healthz`.
- ALB 등록 취소 지연(deregistration delay)은 종료 대기와 맞춰 30초 안팎으로 둔다(기본 300초).
- `frontend/nginx.conf`의 `proxy_pass`(`http://issuer:8081` 등 Docker 서비스 이름)를 Internal ALB 주소로 바꾼다.
- ASG를 쓰면 헬스 체크 유형은 EC2로 둔다. ELB로 두면 RDS 전환처럼 모든 서버가 잠시 비정상인 때 서버가 교체된다.
- 백그라운드 작업은 기본으로 꺼져 있다. 배포 환경변수로 켠다.

| 환경변수 | 서비스 | 켜는 작업 |
| --- | --- | --- |
| `ISSUER_OUTBOX_RELAY_ENABLED=true` | issuer | Broker로 편지 전달 |
| `BROKER_OUTBOX_RELAY_ENABLED=true` | broker | Issuer로 편지 전달 |
| `BLOCKCHAIN_DISPATCH_ENABLED=true` | broker | 체인 전송(DispatchWorker)과 대사·정산 워커 |

전달기를 처음 켤 때의 보완 절차는 [backend/AGENTS.md](../backend/AGENTS.md)의 서비스 간 우편함 절을 따른다.

## MTS 패스키

MTS 패스키 Flyway 변경을 먼저 적용한다. MTS 서비스 환경에 `MTS_PASSKEY_RP_ID`를 배포 사이트의 호스트로, `MTS_PASSKEY_ORIGIN`을 경로 없는 HTTPS Origin으로 설정한다. 예를 들어 MTS가 `https://demo.example.com/mts/`에 있다면 값은 각각 `demo.example.com`과 `https://demo.example.com`이다. 배포 Origin에서 최초 등록한 뒤 로그인할 수 있다. 로컬 검수는 `http://localhost:3003/mts/`에서 진행한다.

## 체인 워커를 켜기 전 필수 설정

`BLOCKCHAIN_DISPATCH_ENABLED=true` 전에 broker 컨테이너에 아래 값이 있어야 한다. 이름은 코드가 읽는 키 그대로다. 값은 AWS SSM Parameter Store(비밀값은 SecureString)에서 배포 때 주입하고, 저장소·이미지·compose 파일에 쓰지 않는다. 키스토어는 파일 경로를 읽으므로 키스토어 파일을 컨테이너에 읽기 전용으로 넣고 그 경로를 준다.

| 설정 | 내용 | 읽는 곳 |
| --- | --- | --- |
| `BLOCKCHAIN_RPC_URL` | Sepolia RPC 주소(https). API 키가 들어가므로 비밀값으로 다룬다 | `SepoliaRpc` |
| `BLOCKCHAIN_CHAIN_ID` | 체인 ID | `SepoliaRpc` |
| `BLOCKCHAIN_OPERATOR_ADDRESS` | Operator 주소 | `DispatchSigner`, `SepoliaRpc` 등 |
| `BLOCKCHAIN_OPERATOR_KEYSTORE_PATH` | Operator 키스토어 파일 경로 | `DispatchSigner` |
| `BLOCKCHAIN_OPERATOR_KEYSTORE_PASSWORD` | Operator 키스토어 비밀번호(비밀값) | `DispatchSigner` |
| `BLOCKCHAIN_OWNER_ADDRESS` | Owner **주소**만. Operator·투자자 주소와 같으면 서명을 거절하는 데 쓴다 | `DispatchSigner`, `InvestorDemoWallet` 등 |
| `BLOCKCHAIN_TREX_FACTORY_ADDRESS` | T-REX Factory 주소 | `ChainRegistrationVerifier`, `ControlChain` |
| `BLOCKCHAIN_INVESTOR_{지갑연결ID}_KEYSTORE_PATH`, `_KEYSTORE_PASSWORD` | 투자자 매도 승인 서명용 데모 키스토어. ID는 UUID를 대문자로 바꾸고 `-`를 `_`로 바꾼 값 | `DispatchSigner` |
| `BLOCKCHAIN_DEMO_ACCOUNT_{계좌ID}_KEYSTORE_PATH`, `_KEYSTORE_PASSWORD` | 지갑 연결 때 데모 지갑 주소 확인용 키스토어 | `InvestorDemoWallet` |
| `BLOCKCHAIN_TRADING_CONTROLS_{종목ID}_ADDRESS`, `_CODE_HASH` | 종목별 거래 통제 컨트랙트 주소와 코드 해시 | `ControlChain` |

- Owner 키(키스토어·비밀번호·개인키)는 broker에 넣지 않는다(ADR-88). Owner 서명은 사람이 따로 한다.
- 지금 `infra/docker-compose.deploy.yml`은 이 중 `BLOCKCHAIN_RPC_URL`, `BLOCKCHAIN_CHAIN_ID`만 넘긴다. 나머지는 배포 때 SSM에서 받은 값을 컨테이너 환경변수로 넣는 방법을 정해야 한다.

## 정상 종료

| 설정 | 기본값 | 위치 |
| --- | --- | --- |
| `server.shutdown` | `graceful` | 각 서비스 `application.yml` |
| `SHUTDOWN_PHASE_TIMEOUT` (`spring.lifecycle.timeout-per-shutdown-phase`) | `30s` | 각 서비스 `application.yml`, `infra/docker-compose.deploy.yml` |
| `STOP_GRACE_PERIOD` (컨테이너 강제 종료까지) | `75s` | `infra/docker-compose.deploy.yml` |

서버를 내릴 때는 다음 순서를 지킨다.

1. ALB 대상 그룹에서 그 서버를 등록 해제한다. 등록 취소 지연 동안 새 요청이 다른 서버로 간다.
2. nginx를 멈춘다. 공식 nginx 이미지는 SIGQUIT으로 멈추게 되어 있어 처리 중인 프록시 요청을 끝내고 내려간다. 같은 `STOP_GRACE_PERIOD`를 쓴다.
3. WAS를 멈춘다(`docker stop`, SIGTERM).

WAS는 종료 신호(SIGTERM)를 받으면 다음 순서로 멈춘다.

1. 스케줄러가 새 주기 실행을 시작하지 않는다. 실행 중인 작업은 끊지 않는다.
2. 웹 서버가 새 요청을 받지 않고 처리 중인 요청을 최대 `SHUTDOWN_PHASE_TIMEOUT` 기다린다.
3. 실행 중인 스케줄 작업을 최대 `SHUTDOWN_PHASE_TIMEOUT` 기다린다.
4. 그래도 남은 작업은 interrupt하고 DB 연결 풀을 닫는다.

`STOP_GRACE_PERIOD`는 `SHUTDOWN_PHASE_TIMEOUT × 2`보다 길어야 한다. 짧으면 대기 중에 SIGKILL로 끊긴다.

중간에 끊겨도 정합성이 유지되는 근거는 다음과 같다.

- 편지 전달: HTTP 전송은 트랜잭션 밖, 결과 기록은 편지마다 짧은 트랜잭션이다. 기록 전에 끊기면 편지는 PENDING으로 남아 다음 실행에서 같은 eventId로 다시 보내고, 받는 쪽 inbox가 중복을 거른다.
- 체인 전송: 아래 절을 본다.

### 체인 전송이 끊겼을 때 (DispatchWorker 기준)

이 절은 지금 코드의 동작이다. broker 담당자의 UNKNOWN 복구 작업(ADR-96)이 들어오면 바뀐다.

서명 결과(tx hash, nonce, 서명 원문)는 시도 상태 SIGNED로 먼저 커밋한 뒤 보낸다. 서명 원문은 새로 만들지 않고 저장된 것만 다시 쓰므로, 다시 보내더라도 같은 hash·nonce의 같은 거래다. 같은 주소·nonce의 거래는 체인에 한 번만 들어간다.

워커는 주기마다 진행 중인 시도의 receipt(`eth_getTransactionReceipt`)부터 조회한다. receipt가 있으면 MINED로 바꾸고, 확정 블록에 들어가면 FINALIZED(성공)·REVERTED(실패)로 끝낸다. receipt가 없으면 아래 순서로 처리한다.

1. 시도가 MINED였으면 거래 조회 없이 그 주기에 바로 UNKNOWN(BC-005)이 된다.
2. 거래 조회(`eth_getTransactionByHash`)에서 거래가 보이면 SUBMITTED로 둔다.
3. 둘 다 아니면 거래 유형과 상태에 따라 다음과 같이 처리한다.

| 거래 | 상태 | 그 주기 동작 |
| --- | --- | --- |
| 모든 거래 | 한 번이라도 SUBMITTED였던 시도(`submitted_at` 있음) | UNKNOWN으로 두고 다시 보내지 않는다 |
| 제어 거래(신원 등록, 이전 제한, 거래 정지·재개) | SIGNED | 요청을 다시 검증한다. 4xx 오류나 형식 오류면 보내지 않고 시도는 REJECTED, 단계는 FAILED. 5xx 등 그 밖의 오류면 SIGNED 그대로 두고 다음 주기에 다시 검증한다. 통과하면 RPC 호출 **전에** UNKNOWN을 커밋하고 한 번만 보낸다 |
| 제어 거래 | UNKNOWN | 자동으로 다시 보내지 않는다. 재시작 뒤에도 같다 |
| 제어 거래가 아닌 거래(발행·소각·체결 이전 등) | SIGNED(보내기 전 또는 보낸 직후 기록 전에 꺼짐) | 저장된 같은 서명 원문을 다시 보낸다 |
| 체결 이전(TRANSFER 단계) | UNKNOWN | 자동으로 다시 보내지 않는다 |
| 제어 거래·체결 이전이 아닌 거래 | UNKNOWN(보내기 실패·응답 hash 불일치) | 서명 주소의 `eth_getTransactionCount(pending)`이 이 nonce보다 크면 UNKNOWN으로 둔다. 크지 않으면 같은 서명 원문을 다시 보낸다 |

보낸 결과는 응답 hash가 같으면 SUBMITTED, 다르면 UNKNOWN, RPC가 실패하면 UNKNOWN으로 기록한다.

- 종료 중 `eth_sendRawTransaction`이 interrupt되면 RPC 실패로 처리되어 UNKNOWN을 기록하려 한다. 이 기록도 실패할 수 있다(interrupt된 스레드에서 연결을 얻지 못하거나, 종료 중이라 연결 풀이 이미 닫힌 경우). 그러면 그 주기의 상태가 그대로 남는다. 제어 거래가 아니면 SIGNED라 다음 기동 때 위 순서대로 receipt·거래 조회 뒤 같은 서명 원문을 다시 보낼 수 있다. 제어 거래는 보내기 전에 이미 UNKNOWN을 커밋했으므로 UNKNOWN이다.
- 어느 경우든 나중에 receipt가 나타나면 다음 주기에 MINED → 확정 처리로 넘어간다. 나타난다는 보장은 없다.
- UNKNOWN(또는 SIGNED·SUBMITTED·MINED)인 시도가 남아 있는 서명 주소는 다음 작업을 서명하지 않는다. Operator 주소는 하나라서 Operator 시도 하나가 UNKNOWN으로 남으면 Operator가 서명하는 모든 체인 작업이 멈춘다.

UNKNOWN이 남았을 때 사람이 확인하는 절차:

1. broker DB에서 남은 시도를 찾는다(읽기만 한다).
   `SELECT id, operation_id, signer_address, nonce, tx_hash, failure_code, signed_at, submitted_at FROM broker.chain_attempts WHERE submission_status = 'UNKNOWN' ORDER BY signed_at;`
2. Sepolia 탐색기나 RPC로 `tx_hash`의 receipt와 거래를 조회한다. receipt가 있으면 다음 주기에 워커가 MINED로 넘기는지 확인한다.
3. 없으면 `eth_getTransactionCount(signer_address, "latest")`와 `nonce`를 비교한다. 카운트가 nonce 이하면 그 nonce는 아직 체인에서 쓰이지 않았다. 카운트가 nonce보다 크면 그 nonce가 쓰였다는 것까지만 알 수 있고, **어떤 거래가 썼는지는 이 값으로 판단할 수 없다.** 탐색기에서 그 주소가 보낸 거래 중 같은 nonce인 거래를 찾아 hash가 `tx_hash`와 같은지 직접 확인한다(같은 서명 원문이면 hash가 같다).
4. DB 상태를 손으로 바꾸거나 서명 원문을 따로 보내지 않는다. 확인 결과(attempt id, tx_hash, nonce, 3에서 찾은 거래 hash)를 broker 담당자에게 넘긴다. 정해진 복구 절차는 ADR-96 작업에서 생긴다.

## 장애 실험 참고

- 종료 중 RPC 전송(`eth_sendRawTransaction`)이 interrupt되면 UNKNOWN(BC-005)을 기록하려 하지만 그 기록도 실패해 SIGNED로 남을 수 있다. 어느 상태로 남았는지에 따라 다시 보내는지가 다르다(위 "체인 전송이 끊겼을 때"). "거래 처리 중 broker 종료" 실험에서 UNKNOWN 건이 생기고 Operator 작업이 멈출 수 있으니, 실험 뒤 위 확인 절차를 따른다.
- 잠금 대기·건너뜀을 보려면 실험 전에 `SHEDLOCK_LOG_LEVEL=debug`로 다시 띄운다. 실험이 끝나면 info로 되돌린다.
- SIGKILL로 죽으면 ShedLock 잠금이 `lockAtMostFor`(기본 5분)까지 남는다. 그동안 다른 서버도 그 작업을 실행하지 않는다. 정상 종료면 작업이 끝날 때 바로 풀린다.
- RDS 예비 DB 전환 중에는 DB를 쓰는 요청이 실패하지만 readiness는 정상이라 ALB가 서버를 빼지 않는다. 전환이 끝난 뒤 DB를 쓰는 요청이 다시 성공하는지(연결 풀이 새 연결을 맺었는지) 확인한다.

## 로그

배포(`SPRING_PROFILES_ACTIVE=deploy`)에서는 한 줄 JSON(ECS 형식)으로 표준 출력에 남긴다. 로컬은 사람이 읽는 기본 형식이다. 서비스 구분은 `service.name`(won-issuer, won-broker, won-mts)이다.

### 공통 필드

MDC에 넣어 JSON 최상위 필드로 남긴다. 키 이름 상수는 `com.woncoin.common.logging.LogFields`다.

| 필드 | 값 | 넣는 곳 |
| --- | --- | --- |
| `requestId` | 요청 ID. `X-Request-Id`가 `[A-Za-z0-9._-]{1,64}`이면 그 값, 아니면 새 UUID | 모든 HTTP 요청(응답 헤더 `X-Request-Id`로도 돌려준다). 다른 서비스 호출에도 같은 헤더로 싣는다 |
| `eventId` | 서비스 간 편지 ID(outbox id = 받는 쪽 inbox event_id) | 편지 전달·수신 |
| `operationId` | `chain_operations.id` | 체인 작업 |
| `attemptId` | `chain_attempts.id` | 서명·전송 시도 |
| `txHash` | 소문자 0x 해시 | 전송·확정·대사 |
| `nonce` | 10진 문자열 | 서명·전송 |
| `securityId` | `securities.id` | 종목 단위 작업, 전수 대사 |

- 편지 전달은 요청 밖이라 `requestId`가 없다. `eventId`로 보내는 서버와 받는 서버의 로그를 잇는다.
- 건수·시간 같은 값은 메시지에 `key=value`로 쓴다(`processed=3`, `durationMs=120`). CloudWatch Logs Insights의 `parse`로 꺼낸다.

### 배치 로그 규칙

- 처리할 건이 있을 때만 시작·종료를 info로 남긴다. 종료에는 처리 건수(결과별)와 `durationMs`를 쓴다. 빈 실행은 남기지 않는다.
- 잠금을 못 잡아 건너뛴 실행: ShedLock의 `Not executing '{이름}'. It's locked.`(DEBUG)로만 남는다. 이 레벨은 잠금을 잡고 놓을 때마다 로그를 남겨 워커가 많은 broker에서 서버마다 하루 수십만 줄이 되므로 기본은 info(`SHEDLOCK_LOG_LEVEL=info`)다. 장애 실험 때만 `SHEDLOCK_LOG_LEVEL=debug`로 켜고 끝나면 되돌린다.
- 건별 실패는 warn으로 사유 코드(errorCode 또는 원인 예외 클래스 이름)와 시도 횟수(`attempts`)를 남긴다.
- FAILED·UNKNOWN 전환은 error(FAILED)·warn(UNKNOWN)으로 이전 상태, 새 상태, 사유 코드를 남긴다.
- 대사 불일치는 error로 `securityId`, 장부 값, 체인 값, 기준 블록 번호, 사유 코드(BC-006 등)를 남긴다.

### 남기지 않는 값

토큰(JWT·서비스 토큰), 비밀번호, 개인키·니모닉, 서명된 원본 거래, 편지·요청 페이로드 원문, 개인정보(이름·연락처·주소·신분증 번호 등), RPC URL(API 키 포함), 원본 파일명. 투자자 지갑 주소도 남기지 않는다(Operator 주소만).

예외는 원인 예외의 클래스 이름과 상태 코드만 메시지에 담는다. 외부 SDK·드라이버 예외는 `ExceptionTypes.chain(e)`로 타입 사슬만 남기고 예외 객체를 로그에 넘기지 않는다. 배포 프로필은 스택을 근본 원인부터 8,192자, 예외마다 40프레임까지만 남긴다. 스택에는 예외 메시지가 함께 들어가므로 원문이 섞일 수 있는 메시지를 예외에 넣지 않는다.

## 로그 보관

`infra/docker-compose.deploy.yml`의 `x-logging` 블록이 서비스마다 Docker json-file 로그를 10MB × 5개로 제한한다. CloudWatch로 보낼 때는 같은 블록의 `driver`를 `awslogs`로 바꾸고 `awslogs-group`, `awslogs-region` 옵션을 넣는다.
