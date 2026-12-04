-- 중복 계좌를 자동 정리하면 기존 권리와 장부 참조가 달라지므로 유일성 위반 시 마이그레이션을 중단한다.
ALTER TABLE broker.securities_accounts
    ADD CONSTRAINT uk_securities_accounts_investor_id UNIQUE (investor_id);
