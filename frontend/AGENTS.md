# frontend/AGENTS.md

루트 AGENTS.md를 먼저 따른다. 아래는 프런트에만 해당한다.

## 구조
- src/pages 는 얇게(주소별 화면 조립만). 기능은 src/features/{기능}/(components, hooks, api).
- 공통은 src/shared (UI, lib/money.ts).
- 화면 3개는 앱 3개다: frontend/issuer(사장님·발행사, 3001), frontend/broker(증권사, 3002), frontend/mts(투자자, 반응형 웹, 3003). 각 앱이 위 src/ 구조를 따로 가진다. 작업하는 앱 폴더 밖을 고치지 않는다. 모바일 앱은 없다(ADR-79, ADR-85).
- Issuer·Broker·MTS 모두 React 19, Vite, React Router를 사용한다. 각 앱은 독립적으로 개발·빌드하며, 배포 시 하나의 Nginx에서 각 앱의 `dist`를 제공한다.
- 프런트엔드에 Next.js를 도입하지 않는다. 화면 라우팅은 React Router로 구현하고, 업무 API는 각 앱의 Spring Boot 서버에서 처리한다.
- 백엔드 주소는 앱마다 VITE_{ISSUER,BROKER,MTS}_API_BASE_URL 중 자기 것만 쓴다.

## 데이터
- API 호출은 openapi-fetch + 자동 생성 타입. API 타입을 손으로 쓰지 않는다. 생성 파일은 수정 금지.
- 서버 데이터는 TanStack Query로만. Zustand에 복사하지 않는다(Zustand는 모달 열림 같은 화면 상태만).
- 폼은 React Hook Form + Zod. 브라우저 검사는 편의용이고 진짜 검사는 서버.

## 금액·표시
- 금액·수량 계산과 표시 변환은 shared/lib/money.ts 에서만, bigint로. parseFloat·Number() 금지.
- 주소는 EIP-55 형식으로 표시. 시간은 표시할 때만 KST로 바꾼다.

## ⭐ 송금·발행 화면
- Idempotency-Key는 화면을 열 때 만들고, 성공하면 새로 만든다. 버튼을 누를 때 만들지 않는다.
- 행동 버튼은 응답의 _links에 있을 때만 보여 준다.
- 에러는 detail을 보여 주고, 분기는 code로 한다. 메시지 문구로 분기하지 않는다.

## 지갑
- 수탁형이다. wagmi, MetaMask 연결, 브라우저 서명 코드를 넣지 않는다.

## 리뷰 기준 (토스 Frontend Fundamentals)
- 가독성: 복잡한 조건·매직 넘버에 이름을 붙인다.
- 예측 가능성: 이름에 없는 동작을 숨기지 않는다. 같은 종류 훅은 반환 모양을 맞춘다.
- 응집도: 함께 바뀌는 파일은 같은 기능 폴더에.
- 결합도: props를 여러 단계 내려보내지 않는다.
