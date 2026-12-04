# Broker 포털

`o2minga/broker-web`의 현업 화면과 모의 업무 흐름을 React, React Router, Vite로 이관했다. 기준 커밋은 `4f6bbc0`이다. Issuer·MTS 프론트는 기존 실행 방식을 사용한다.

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

## Nginx 실행

루트에서 `docker compose -f infra/docker-compose.broker-portal.yml up --build`로 실행한다. 배포 예시는 별도 호스트의 루트 경로에 Broker 앱을 서빙한다. Nginx가 화면 URL을 `index.html`로 넘기고 로그인·포털 API만 내부 API 컨테이너로 프록시한다. Spring Boot 인증을 연결할 경우 포털 API 컨테이너에서 접근 가능한 주소를 `BROKER_PORTAL_BACKEND_API_URL`에 지정한다.

모노레포 CI의 `pnpm fe:lint`, `pnpm fe:typecheck`, `pnpm fe:build`에 Broker도 포함된다.
