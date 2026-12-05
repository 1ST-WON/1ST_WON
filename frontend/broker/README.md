# Broker 포털

`o2minga/broker-web`의 현업 화면과 모의 업무 흐름을 React, React Router, Vite로 이관했다. 기준 커밋은 `4f6bbc0`이다. Issuer·MTS도 React와 Vite로 독립 빌드한다.

## 로컬 실행

루트의 `.nvmrc`와 `packageManager` 버전을 사용한다.

```sh
pnpm install --frozen-lockfile
pnpm --filter broker dev
pnpm --filter broker lint
pnpm --filter broker typecheck
pnpm --filter broker test
pnpm --filter broker build
```

브라우저는 `http://localhost:3002`로 접속한다. dev 명령은 Vite와 로컬 포털 API(기본 3102)를 함께 실행한다. 로컬 모의 계정은 로그인 화면의 **테스트 계정 자동 입력**으로 사용할 수 있다. `frontend/broker/.env.example`을 `.env`로 복사해 포트나 인증 연동 주소를 바꿀 수 있다.

별도 터미널 두 개에서 `pnpm --filter broker start`와 `pnpm --filter broker preview`를 실행하면 빌드된 화면을 확인할 수 있다.

## 인증과 업무 API

- `BACKEND_API_URL`을 비워 두면 포털 API가 모의 로그인과 원본 메모리 저장소를 사용한다. 모의 상태는 API 프로세스가 재시작되면 초기화된다.
- `BACKEND_API_URL=http://localhost:8082`를 설정하면 로그인·로그아웃이 Broker Spring Boot 인증 API를 사용한다. JWT는 포털 API에서 HttpOnly 쿠키로 관리한다. 업무 화면의 조회·변경은 현재 원본과 동일한 모의 저장소를 쓴다.
- 기존 모의 `/api/v1/*` 수신 API는 포털 API 프로세스에 있다. Issuer·MTS의 실제 서비스 간 호출은 각 백엔드의 기존 내부 경로를 사용한다. 실서비스 API 매핑은 화면별로 진행한다.
- `PORTAL_ORIGIN`은 브라우저에서 접속하는 정확한 출처를 사용한다. TLS 배포 시 `PORTAL_SECURE_COOKIE=true`를 설정한다.

## 통합 배포

[인프라 배포 절차](../../infra/README.md#프런트엔드-통합-배포)를 따른다. Broker Dockerfile은 `/broker/`용 정적 파일을 빌드한다. 공용 Nginx는 화면을 `/broker/`에서 제공하고 `/broker/api/*`를 Broker Spring Boot의 `/api/*`로 전달한다.

통합 배포에는 JWT 인증과 업무 API 연결을 완료한 Broker 화면이 필요하다. 위 포털 API 실행 방법은 현재 로컬 개발용이다.

모노레포 CI의 `pnpm fe:lint`, `pnpm fe:typecheck`, `pnpm fe:build`에 Broker도 포함된다.
