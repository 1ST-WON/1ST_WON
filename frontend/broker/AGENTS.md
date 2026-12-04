# Broker frontend

Broker는 React Router와 Vite를 사용한다. `src/app`의 화면은 `src/App.tsx`에서 경로를 등록한다. 기존 모의 업무 상태와 인증은 `server/`가 처리한다. 새 포털 API 동작을 추가할 때는 `server/reads.ts` 또는 `server/actions.ts`에 허용 대상만 등록한다.

명령과 환경 설정은 README.md를 따른다. 실제 Broker API 연동에는 팀의 OpenAPI 타입 생성과 금액·수량·멱등성 규칙을 적용한다.
