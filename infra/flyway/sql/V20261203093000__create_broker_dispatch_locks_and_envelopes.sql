CREATE TABLE broker.shedlock (
    name VARCHAR(64) PRIMARY KEY,
    lock_until TIMESTAMP NOT NULL,
    locked_at TIMESTAMP NOT NULL,
    locked_by VARCHAR(255) NOT NULL
);

CREATE TABLE broker.chain_dispatch_envelopes (
    attempt_id UUID PRIMARY KEY REFERENCES broker.chain_attempts(id),
    signed_transaction TEXT NOT NULL
);

GRANT SELECT, INSERT, UPDATE ON broker.shedlock TO "${broker_db_user}";
GRANT SELECT, INSERT, DELETE ON broker.chain_dispatch_envelopes TO "${broker_db_user}";
