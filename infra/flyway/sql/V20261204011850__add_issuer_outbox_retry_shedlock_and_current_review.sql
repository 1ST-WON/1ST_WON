-- add_issuer_outbox_retry_shedlock_and_current_review

-- ADR-93: Broker로 보내는 편지의 재시도 횟수·다음 시도 시각·마지막 실패 코드를 남기고, 최대 횟수를 넘거나 다시 보내도 소용없는 실패는 FAILED로 보관한다.
-- 컬럼은 기본값이 있어 옛 버전 앱의 INSERT도 그대로 들어간다.
ALTER TABLE issuer.integration_outboxes
    ADD COLUMN attempt_count INT NOT NULL DEFAULT 0,
    ADD COLUMN next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    ADD COLUMN last_error_code TEXT,
    ADD COLUMN delivery_order BIGINT GENERATED ALWAYS AS IDENTITY,
    ADD CONSTRAINT integration_outboxes_attempt_count_check CHECK (attempt_count >= 0);

ALTER TABLE issuer.integration_outboxes
    DROP CONSTRAINT integration_outboxes_status_check,
    ADD CONSTRAINT integration_outboxes_status_check CHECK (status IN ('PENDING', 'DELIVERED', 'FAILED'));

-- 생성 시각은 같을 수 있고 UUID는 순서가 없어, 저장 순서는 자동 증가 번호(delivery_order)로 정한다.
-- 전달기는 보낼 PENDING 행만 aggregate별 저장 순서로 읽는다.
CREATE INDEX ix_integration_outboxes_pending
    ON issuer.integration_outboxes (aggregate_id, delivery_order)
    WHERE status = 'PENDING';

CREATE TABLE issuer.shedlock (
    name VARCHAR(64) PRIMARY KEY,
    lock_until TIMESTAMP NOT NULL,
    locked_at TIMESTAMP NOT NULL,
    locked_by VARCHAR(255) NOT NULL
);

-- Broker 심사 결과가 지금 심사에 대한 것인지 확인하려고 Issuer가 만든 심사 ID를 사업에 남긴다.
-- 같은 심사 안에서 Broker가 1씩 올리는 결과 순번 중 마지막으로 반영한 값을 남겨, 늦게 온 옛 결과로 상태가 되돌아가지 않게 한다.
ALTER TABLE issuer.projects
    ADD COLUMN current_review_id UUID,
    ADD COLUMN current_review_sequence BIGINT NOT NULL DEFAULT 0,
    ADD CONSTRAINT projects_current_review_sequence_check CHECK (current_review_sequence >= 0);

GRANT SELECT, INSERT, UPDATE ON issuer.shedlock TO "${issuer_db_user}";
