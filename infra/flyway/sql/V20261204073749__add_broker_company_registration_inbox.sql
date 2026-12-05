-- add_broker_company_registration_inbox

CREATE TABLE broker.company_registration_requests (
    company_id UUID PRIMARY KEY,
    requested_at TIMESTAMPTZ NOT NULL
);

GRANT SELECT, INSERT, UPDATE ON broker.company_registration_requests TO "${broker_db_user}";
