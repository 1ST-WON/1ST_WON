# backend/AGENTS.md (Spring Boot)

루트 AGENTS.md를 먼저 따른다. 아래는 백엔드에만 해당한다.

## 구조
- 서비스 3개: backend/issuer(com.woncoin.issuer), backend/broker(com.woncoin.broker), backend/mts(com.woncoin.mts).
- 기능별 패키지: com.woncoin.{서비스}.{기능}/controller, service, repository, entity, dto
- Web3j 호출·서명·키는 com.woncoin.broker.blockchain 에서만. 다른 패키지·서비스에서 Web3j를 import하지 않는다.
- 여러 서비스 공통(JWT 인증·보안 설정, 전역 예외, Clock)은 backend/common(com.woncoin.common). 서비스 이름을 넣지 않고, 서비스마다 다른 값(aud, role, 공개 경로)은 각 서비스의 SecurityPolicy Bean으로 넘긴다.
- 한 서비스 안의 공통(설정, 응답, 유틸 등)은 com.woncoin.{서비스}.global
- 호출은 controller → service → repository 한 방향. controller는 Entity를 반환하지 않고 DTO로 바꾼다.
- DTO는 Java record.
- 다른 서비스 조회는 {서비스}.global.client의 RestClient 클래스에서만 한다. 연결·읽기 타임아웃, 리다이렉트 금지, 서비스 토큰 확인을 두고 실패는 BusinessException으로 바꾼다.
- 다른 서비스 응답 분류: 404 → 404 COMMON-004, 그 밖의 4xx·리다이렉트(토큰·요청 오류) → 500 COMMON-999 error 로그, 5xx·429·연결 실패·시간 초과 → 503 COMMON-009 warn 로그, 본문 없음·파싱 실패·필수 필드 없음 → 500 COMMON-999. 원인 예외는 담고, 로그에는 경로·상태 코드만 남긴다(토큰 금지). 타임아웃은 설정값으로 둔다. 상태 코드를 먼저 분류하고 2xx일 때만 본문을 읽는다.
- BusinessException의 원인으로는 응답 원문이나 하위 라이브러리 예외(본문 조각·헤더 값이 들어갈 수 있다)를 넣지 않고, 경로·상태 코드·원인 예외의 클래스 이름만 담은 예외를 넣는다.
- 다른 서비스를 부르는 조회 API 확인 순서: 사용자 존재·ACTIVE → (필요하면) 다른 서비스로 대상의 사업 확인 → 사업 있음·멤버 → 다른 서비스 조회. 사용자 확인에서 거절되면 다른 서비스를 부르지 않는다.

## Lombok
- 허용: @Getter, @RequiredArgsConstructor, @Slf4j, @NoArgsConstructor(access = PROTECTED),
  @Builder(생성자·정적 메서드에만)
- 금지: @Data, @Setter, @AllArgsConstructor, Entity의 @ToString·@EqualsAndHashCode
- 값 변경은 setter 대신 이름 있는 메서드(deposit 등)에서 규칙을 검사하며 한다.

## 예외·검증·트랜잭션
- Service는 BusinessException(에러코드)만 던진다. 응답은 @RestControllerAdvice 한 곳.
- 에러 코드는 기능별 enum(TokenErrorCode), 형식은 "도메인-번호"(TOKEN-001).
- controller에 try-catch 금지. catch 후 무시 금지.
- 형식 검사는 요청 DTO(@Valid), DB가 필요한 규칙은 Service.
- 금액 문자열 필드는 StrictStringDeserializer로 JSON 숫자를 거절하고, 자유 입력 문자열은 @NoNullCharacter로 NUL 문자를 거절한다.
- @ModelAttribute는 같은 이름의 헤더도 바인딩하므로 쿼리·폼 전용 조건은 @InitBinder로 헤더 바인딩을 끈다.
- 멤버가 아닌 대상과 없는 대상은 같은 404 COMMON-004로 존재 여부를 숨긴다.
- @Transactional은 Service에만. 조회는 readOnly = true.

## ⭐ 블록체인 거래 (되돌릴 수 없다)
- 순서: ① DB에 PENDING 저장·커밋 → ② 트랜잭션 밖에서 전송, txHash 받으면 SUBMITTED
  → ③ receipt 확인 후 COMPLETED / FAILED
- @Transactional 안에서 블록체인에 전송하지 않는다.
- nonce: 주소마다 한 줄(순서대로) 전송.
- broker가 서명하는 계정은 Operator 하나다. Owner 키를 broker 코드·설정에 넣지 않는다(ADR-88).
- 발행·이전·동결·소각은 업무 컨트랙트 함수를 부른다. ERC-3643 Token 함수를 직접 부르지 않는다.
- 매도 승인(approve)은 그 투자자의 데모 키로 서명한다. 투자자 주소도 주소별 nonce를 쓴다.
- 재시작 시 SUBMITTED는 결과만 다시 확인한다. 다시 보내지 않는다.
- 확정 블록 수, polling 주기는 설정값. 코드에 숫자를 쓰지 않는다.

## ⭐ 중복 요청 (멱등성)
- 돈·상태가 바뀌는 POST는 Idempotency-Key 헤더 필수(없으면 400).
- 키는 DB UNIQUE. 같은 키·같은 내용이면 처음 결과 반환, 다른 내용이면 409.
- 멱등 처리는 common의 IdempotencyService를 각 서비스가 자기 스키마로 @Bean 등록해 쓴다(issuer: global/idempotency). @Service로 자동 등록하지 않는다.
- 상태를 바꾸는 POST 처리 순서: 요청 형식 검사(@Valid) → 사용자 행 잠금·상태 확인 → 소속 확인 → 멱등 처리 → (새 요청만) 업무 조건 확인 → 저장. 거절된 요청은 같은 트랜잭션에서 롤백되어 멱등 기록에 남지 않는다.

## 파일 저장
- 파일은 {서비스}.global.storage의 ObjectStorage로만 저장한다.
- 파일 형식은 확장자가 아니라 파일 앞부분 시그니처로 판별한다. 내용은 시그니처만 검사하고 구조는 검증하지 않는다. 원본 파일명은 저장하지도 로그에 남기지도 않는다.
- multipart 입력은 파트에서만 읽는다(쿼리 파라미터·헤더의 같은 이름은 무시). 각 파트는 정확히 1개여야 한다.
- 업로드는 잠금·트랜잭션 밖에서 하고, DB 저장이 실패하거나 멱등 재생이면 올린 파일 삭제를 시도한다. 삭제는 최선 노력이다. 지우기 전에 새 읽기로 그 키를 가리키는 행이 없는지 확인하고, 커밋 결과가 불명확하거나 확인이 실패하면 보존한다.
- 업무 조건(대상 상태 등)은 멱등 처리 뒤 새 요청에서만 본다. 같은 키 재요청은 조건이 바뀌어도 처음 결과를 돌려준다.

## 서비스 간 우편함 (ADR-93)
- 상대 서버의 업무 상태를 바꾸거나 상대가 결과를 알려 줘야 하면 outbox·inbox 편지, 보기만 하면 내부 HTTP 조회다.
- 보내기: common의 OutboxWriter로 업무 저장과 같은 트랜잭션에 넣는다(멱등 처리 callback 안에서 넣어 재생 때 편지가 늘지 않게). 트랜잭션 밖에서 넣으면 예외다.
- 전달: common의 OutboxRelay를 ShedLock 잠금 메서드에서 부른다. 보낼 event_type만 읽고, 저장 순서(자동 증가 번호)로 보내며 같은 aggregate의 앞 PENDING이 있으면 뒤 편지는 건너뛴다. 한 번 실행은 배치 시간 상한을 넘기면 멈춘다. 조회·결과 기록 트랜잭션에는 SET LOCAL lock_timeout·statement_timeout(db-timeout)을 건다. 시작 때 모든 시간 설정이 양수이고 lock-at-most > 배치 상한 + 연결 + 읽기 + db-timeout × 2 + 여유인지 검사한다. HTTP는 트랜잭션 밖, 결과 기록은 행마다 짧은 트랜잭션. 5xx·429·연결·시간 초과는 재시도(최대 10회, 지수 백오프), 그 밖은 바로 FAILED. 시각은 DB now()로 비교한다.
- 받기: 형식 검사 → common의 InboxRecorder(INSERT ON CONFLICT DO NOTHING, 0행이면 이미 처리) → 반영을 한 트랜잭션에 한다. 형식 오류·모르는 종류는 400이고 inbox에 남기지 않는다. 지금 상태와 맞지 않는 편지(늦게 온 옛 결과)는 기록만 하고 warn 로그 후 200이다.
- 내부 수신 경로는 사용자 JWT 체인보다 앞선 별도 SecurityFilterChain에서 서비스 토큰(32자 이상 보이는 ASCII, 방향마다 다른 값)으로만 통과시킨다.
- 원본 파일명·업로더 등 시스템이 만드는 값은 편지에 싣지 않는다. 기업이 작성한 업무 내용(예: 실적 요약문)은 그대로 전달하고, 화면에서 개인정보 입력 금지를 안내한다. 분산원장의 개인정보 금지(ADR-65)와는 별개다.
- 편지에 토큰을 넣지 않고, 로그·실패 코드에는 상태 코드와 원인 예외 클래스 이름만 남긴다.
- 전달기를 처음 켤 때는 그 전에 등록되어 COMPANY_REGISTRATION_REQUESTED가 없는 PENDING 기업에 편지를 보완하는 일회성 절차(02 우편함 절의 SQL, 기업 ID 기준 중복 없음)를 먼저 실행한다.
- 테스트에서 ShedLock 테이블은 비우지 않는다(ShedLock이 잠금 행이 있다고 기억해 UPDATE만 한다).

## 로그 (상세는 infra/OPERATIONS.md)
- 공통 필드 이름은 requestId, eventId, operationId, attemptId, txHash, nonce, securityId. common의 LogFields 상수로 MDC에 넣는다.
- 요청 ID는 common의 RequestIdFilter가 넣고, 다른 서비스를 부르는 RestClient에는 RequestIdPropagator를 건다.
- 배치는 처리할 건이 있을 때만 시작·종료(결과별 건수, durationMs)를 남기고, 건별 실패는 사유 코드와 시도 횟수, FAILED·UNKNOWN 전환과 대사 불일치는 반드시 남긴다.
- 토큰, 비밀번호, 개인키, 서명된 원본 거래, 페이로드 원문, 개인정보, 투자자 지갑 주소는 로그에 남기지 않는다.

## 이벤트 수신
- polling. 마지막 처리 블록 번호를 DB에 저장하고 이어서 읽는다.
- (txHash, logIndex) UNIQUE. 백그라운드 작업은 ShedLock으로 한 곳에서만.

## 세 장부
- 연계장부(권리자 이름·주소, 수량 변경 사유)는 UPDATE로 덮어쓰지 않고 새 행을 추가한다.
- 수량 변경 사유 행에는 txHash를 함께 저장한다.
- 배분금 계산에는 기준 블록 번호를 기록한다.
- 회원 식별은 "신분증 종류 + 번호(암호화)". 주민번호 전용 칼럼을 만들지 않는다.
- 국적·한도 같은 투자 규칙은 서명 전에 Service에서 검사한다.

## API
- URL /api/v1/{복수형-kebab}. JSON camelCase. 금액·수량은 문자열.
- 실패 응답은 RFC 9457 Problem Details + code. 목록은 { items, page, size, totalCount }.
- 시간은 Instant, JSON은 ISO 8601 UTC. 주소·해시는 소문자로 저장·비교.
- _links(HATEOAS)는 상태가 바뀌는 리소스의 단건 응답에만.
- API 명세 원본은 infra/specs/02_API_SPEC.md다. API를 바꾸면 같은 PR에서 이 문서를 고친다.
- openapi.json은 손으로 관리한다(springdoc 미도입). 컨트롤러·DTO를 바꾸면 같은 PR에서 openapi.json도 고친다.

## DB 마이그레이션 (Flyway)
- 새 파일은 pnpm db:new 로만 만든다(위치 infra/flyway/sql/, 서비스 안에 두지 않는다). 적용된 파일은 절대 수정하지 않는다.
- 한 번의 배포에는 옛 버전 앱과 호환되는 변경만. 삭제·이름 변경·NOT NULL 추가는 늘리기 → 옮기기 → 줄이기.

## 테스트
- Service 단위: BDDMockito(given/then) + AssertJ. 메서드 이름은 한국어(발행_한도를_넘으면_예외가_난다).
- Repository·마이그레이션·중복 요청·동시 요청·롤백: Testcontainers(PostgreSQL). 블록체인 통합 테스트 방식은 아직 정하지 않았다. 임의로 만들지 말고 묻는다.
- assert 없는 테스트 금지. 버그 수정은 재현 테스트부터.

## 의존성
- 버전은 gradle/libs.versions.toml 에만. build.gradle.kts에 버전 숫자를 쓰지 않는다. Jitpack 금지.
