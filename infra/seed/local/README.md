# 로컬 전용 개발 계정 (운영 금지)

로컬 개발과 화면 확인에만 쓰는 계정이다. **운영 DB에는 절대 넣지 않는다.** 비밀번호가 이 문서에 공개되어 있다.

| 서비스 | loginId | password | role | status |
| --- | --- | --- | --- | --- |
| broker | `staff01` | `password1` | STAFF | ACTIVE |

## 사용법

```bash
pnpm infra:up
pnpm db:migrate
pnpm db:seed:local
```

- 루트 `.env`가 필요하다. 시드는 앱 계정(`BROKER_DB_USER`)으로 들어간다.
- 여러 번 실행해도 된다. 이미 있으면 비밀번호와 status를 위 값으로 되돌린다.
- 로그인: `POST http://localhost:8082/api/v1/broker/auth/login` 에 `{"loginId":"staff01","password":"password1"}`

세 서비스의 업무 샘플은 직원 시드 적용 후 `pnpm db:demo:local`로 준비한다. [서비스별 확인 결과](../../README.md#로컬-테스트-데이터)를 참고한다.

## 운영에 들어가지 않는 이유

- 이 폴더는 Flyway 마이그레이션 위치(`infra/flyway/sql`) 밖에 있어 `pnpm db:migrate`가 읽지 않는다.
- `seed-local` 서비스는 별도 파일 `infra/docker-compose.seed.yml`에 있어서 배포 명령(`pnpm infra:up`, `pnpm deploy:up` 등)은 이 서비스를 읽지 않는다. 직원·업무 데모 명령만 이 파일을 함께 읽는다.
- `infra/docker-compose.yml`과 `infra/docker-compose.deploy.yml`에는 seed 서비스가 없다.
- 두 명령은 로컬 개발 전용이다.
