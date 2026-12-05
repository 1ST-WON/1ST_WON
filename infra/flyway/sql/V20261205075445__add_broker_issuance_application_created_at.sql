-- add_broker_issuance_application_created_at
-- 현재 계약은 사업의 가장 최근 발행 신청에서 고른다. 기존 행은 마이그레이션 시각으로 같아져 id 순이 된다.
ALTER TABLE broker.issuance_applications
    ADD COLUMN created_at TIMESTAMPTZ NOT NULL DEFAULT now();
