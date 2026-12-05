# Broker 포털

Broker 웹은 React, React Router, Vite로 실행한다. 브라우저는 `http://localhost:3002`로 접속하고, 같은 출처의 `/api`는 Broker Spring Boot(8082)로 전달된다.

## 로컬 실행

저장소 루트에서 환경 점검과 개발 명령을 실행한다. 로그인에는 Broker DB의 개발용 직원 계정이 필요하다. 로컬 DB·시드 준비는 [인프라 README](../../infra/README.md)를 따른다.

```sh
pnpm check-env
pnpm be:broker:run
pnpm fe:dev
```

Broker API 포트가 다르면 `frontend/broker/.env`의 `BROKER_API_PROXY_URL`을 지정한다. API 타입은 Broker OpenAPI에서 생성하며 브라우저 개발 서버를 시작하거나 빌드할 때 최신 타입으로 갱신된다.

## 인증과 업무 API

- Access Token 수명은 1시간이다. 프런트 화면 메모리에 보관하고 Bearer 헤더로 보낸다.
- Refresh Token은 최초 로그인부터 최대 8시간 유효하다. Broker API가 `Secure`, `HttpOnly`, `SameSite=Strict` 쿠키로 발급한다. 화면 진입과 Access Token 만료 시 갱신하고, 성공하면 쿠키 값을 교체한다. 토큰은 브라우저 Web Storage에 보관하지 않는다.
- 기업 등록 목록·승인·반려, 직원 주문 목록·상세, 종목 생성·목록·상세와 컨트랙트 배포 결과 등록은 Spring Boot를 호출한다. 기존 모의 조회·변경을 사용하는 화면은 브라우저 메모리에서 실행되며 페이지를 새로고침하면 모의 상태가 초기화된다.
- [Broker 인증 API 계약](../../infra/specs/02_API_SPEC.md#broker-토큰-갱신-전환-174) · [화면별 API 대응](docs/화면_API_번호_대응표.md)

## 통합 배포

[인프라 배포 절차](../../infra/README.md#프런트엔드-통합-배포)를 따른다. Broker Dockerfile은 `/broker/`용 정적 파일을 빌드한다. 공용 Nginx가 `/broker/api/*`를 Broker Spring Boot의 `/api/*`로 전달한다. 외부 배포에서 갱신 쿠키를 사용하려면 브라우저 접속 주소에 HTTPS를 적용한다.

## 검증

`pnpm fe:lint`, `pnpm fe:typecheck`, `pnpm fe:build`에 Broker가 포함된다. Broker 갱신·재시도 테스트는 `pnpm --filter broker test`로 실행한다.
