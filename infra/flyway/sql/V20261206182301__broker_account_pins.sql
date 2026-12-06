CREATE TABLE broker.account_pins (
    account_id UUID PRIMARY KEY REFERENCES broker.securities_accounts (id) ON DELETE CASCADE,
    pin_hash TEXT NOT NULL,
    failed_attempts SMALLINT NOT NULL DEFAULT 0 CHECK (failed_attempts BETWEEN 0 AND 5),
    locked_until TIMESTAMPTZ,
    CHECK ((failed_attempts = 5) = (locked_until IS NOT NULL))
);

GRANT SELECT, INSERT, UPDATE ON broker.account_pins TO "${broker_db_user}";
