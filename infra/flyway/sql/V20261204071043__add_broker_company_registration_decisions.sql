-- add_broker_company_registration_decisions

ALTER TABLE broker.integration_outboxes
    ADD COLUMN attempt_count INT NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
    ADD COLUMN next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    ADD COLUMN last_error_code TEXT,
    ADD COLUMN delivery_order BIGINT GENERATED ALWAYS AS IDENTITY,
    DROP CONSTRAINT integration_outboxes_status_check,
    ADD CONSTRAINT integration_outboxes_status_check CHECK (status IN ('PENDING', 'DELIVERED', 'FAILED'));

CREATE INDEX ix_integration_outboxes_pending
    ON broker.integration_outboxes (aggregate_id, delivery_order)
    WHERE status = 'PENDING';

CREATE TABLE broker.company_registration_decisions (
    company_id UUID NOT NULL,
    requested_at TIMESTAMPTZ NOT NULL,
    decision TEXT NOT NULL CHECK (decision IN ('APPROVED', 'REJECTED')),
    reason TEXT,
    decided_at TIMESTAMPTZ NOT NULL,
    decided_by BIGINT NOT NULL REFERENCES broker.users(id),
    PRIMARY KEY (company_id, requested_at),
    CHECK (decision <> 'REJECTED' OR (reason IS NOT NULL AND btrim(reason) <> ''))
);

GRANT SELECT, INSERT ON broker.company_registration_decisions TO "${broker_db_user}";
