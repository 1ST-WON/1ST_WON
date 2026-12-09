# Broker

## 사업 심사 AI 예비 위험도

로컬에서 진단을 활성화하려면 루트 `.env`에 `BROKER_RISK_AI_ENABLED=true`를 설정하고 테스트용 `OPENAI_API_KEY`를 등록한 뒤 `pnpm be:broker:run`으로 Broker를 실행한다. 기본 모델은 `gpt-4o-mini`, 기본 제한 시간은 20초다. 필요하면 `BROKER_RISK_AI_MODEL`, `BROKER_RISK_AI_TIMEOUT`으로 바꿀 수 있다.

OpenAI에 사업 요약, 자금 용도, 총사업비, 증빙 유형을 전송한다. 사업명, 기업·직원 식별자, 첨부 파일 원문은 전송 대상에서 제외한다. 자유 입력의 정형 식별정보는 전송 전에 가리며, 시연에는 개인정보가 없는 합성 사업 자료를 사용한다.
