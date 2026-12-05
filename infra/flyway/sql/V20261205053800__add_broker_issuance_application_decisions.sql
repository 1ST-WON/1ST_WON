-- add_broker_issuance_application_decisions

ALTER TABLE broker.issuance_applications
    ADD COLUMN requested_at TIMESTAMPTZ,
    ADD COLUMN decided_at TIMESTAMPTZ,
    ADD COLUMN decided_by BIGINT REFERENCES broker.users(id),
    ADD COLUMN decision_reason TEXT;

ALTER TABLE broker.investment_contracts ADD COLUMN terms TEXT;

