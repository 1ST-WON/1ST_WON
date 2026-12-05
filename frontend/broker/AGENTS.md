# Broker frontend

Broker는 React Router와 Vite를 사용한다. `src/app`의 화면은 `src/App.tsx`에서 경로를 등록한다. 인증과 연동된 업무 호출은 8082를 사용한다. 미연동 화면의 모의 조회·변경은 브라우저 메모리에서 처리한다.

명령과 환경 설정은 README.md를 따른다. 실제 Broker API 연동에는 팀의 OpenAPI 타입 생성과 금액·수량·멱등성 규칙을 적용한다.
