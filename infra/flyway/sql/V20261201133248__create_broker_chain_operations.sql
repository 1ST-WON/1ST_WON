-- create_broker_chain_operations

CREATE TABLE broker.chain_operations (
    id UUID DEFAULT gen_random_uuid(),
    security_id UUID NOT NULL REFERENCES broker.securities (id),
    operation_type TEXT NOT NULL,
    business_id UUID NOT NULL,
    work_key TEXT NOT NULL,
    payload_hash TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'PENDING',
    phase TEXT NOT NULL DEFAULT 'VALIDATE',
    chain_id BIGINT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    failure_code TEXT,
    completed_at TIMESTAMPTZ,
    PRIMARY KEY (id),
    UNIQUE (work_key),
    UNIQUE (operation_type, business_id),
    UNIQUE (id, chain_id),
    CHECK (work_key <> ('0x' || repeat('0', 64))),
    CHECK (work_key ~ '^0x[0-9a-f]{64}$'),
    CHECK (payload_hash ~ '^0x[0-9a-f]{64}$'),
    CHECK (status IN ('PENDING', 'PROCESSING', 'WAITING_APPROVAL', 'WAITING_FINALITY', 'RECONCILING', 'COMPLETED', 'FAILED', 'ON_HOLD')),
    CHECK (phase IN ('VALIDATE', 'OWNER_APPROVAL', 'REGISTER', 'APPROVE_ALLOWANCE', 'UNPAUSE', 'ISSUE', 'TRANSFER', 'PAUSE', 'REDEEM', 'VERIFY_EVENT', 'APPLY_LEDGER', 'RECONCILE')),
    CHECK (chain_id > 0)
);

CREATE TABLE broker.chain_operation_steps (
    id UUID DEFAULT gen_random_uuid(),
    operation_id UUID NOT NULL REFERENCES broker.chain_operations (id),
    step_type TEXT NOT NULL,
    sequence INT NOT NULL,
    status TEXT NOT NULL DEFAULT 'PENDING',
    PRIMARY KEY (id),
    UNIQUE (operation_id, sequence),
    UNIQUE (id, operation_id),
    CHECK (step_type IN ('VALIDATE', 'OWNER_APPROVAL', 'REGISTER', 'APPROVE_ALLOWANCE', 'UNPAUSE', 'ISSUE', 'TRANSFER', 'PAUSE', 'REDEEM', 'VERIFY_EVENT', 'APPLY_LEDGER', 'RECONCILE')),
    CHECK (sequence >= 0),
    CHECK (status IN ('PENDING', 'PROCESSING', 'WAITING_FINALITY', 'COMPLETED', 'FAILED', 'ON_HOLD'))
);

CREATE TABLE broker.chain_attempts (
    id UUID DEFAULT gen_random_uuid(),
    operation_id UUID NOT NULL,
    chain_id BIGINT NOT NULL,
    signer_address TEXT NOT NULL,
    nonce NUMERIC(78,0) NOT NULL,
    tx_hash TEXT,
    submission_status TEXT NOT NULL DEFAULT 'CREATED',
    receipt_status INT,
    block_number BIGINT,
    block_hash TEXT,
    submitted_at TIMESTAMPTZ,
    failure_code TEXT,
    step_id UUID NOT NULL,
    signed_at TIMESTAMPTZ,
    finalized_at TIMESTAMPTZ,
    gas_used NUMERIC(78,0),
    effective_gas_price NUMERIC(78,0),
    PRIMARY KEY (id),
    FOREIGN KEY (operation_id, chain_id) REFERENCES broker.chain_operations (id, chain_id),
    FOREIGN KEY (step_id, operation_id) REFERENCES broker.chain_operation_steps (id, operation_id),
    UNIQUE (chain_id, tx_hash),
    UNIQUE (id, chain_id, tx_hash),
    CHECK (submission_status IN ('CREATED', 'REJECTED') OR (tx_hash IS NOT NULL AND signed_at IS NOT NULL)),
    CHECK ((tx_hash IS NULL) = (signed_at IS NULL)),
    CHECK (submission_status <> 'CREATED' OR tx_hash IS NULL),
    CHECK (receipt_status IN (0, 1)),
    CHECK (chain_id > 0),
    CHECK (signer_address ~ '^0x[0-9a-f]{40}$'),
    CHECK (nonce BETWEEN 0 AND 115792089237316195423570985008687907853269984665640564039457584007913129639935),
    CHECK (tx_hash ~ '^0x[0-9a-f]{64}$'),
    CHECK (submission_status IN ('CREATED', 'SIGNED', 'SUBMITTED', 'MINED', 'FINALIZED', 'REVERTED', 'UNKNOWN', 'REPLACED', 'REJECTED')),
    CHECK (block_number >= 0),
    CHECK (block_hash ~ '^0x[0-9a-f]{64}$'),
    CHECK (gas_used BETWEEN 0 AND 115792089237316195423570985008687907853269984665640564039457584007913129639935),
    CHECK (effective_gas_price BETWEEN 0 AND 115792089237316195423570985008687907853269984665640564039457584007913129639935)
);

CREATE TABLE broker.chain_events (
    id UUID DEFAULT gen_random_uuid(),
    attempt_id UUID NOT NULL,
    chain_id BIGINT NOT NULL,
    tx_hash TEXT NOT NULL,
    log_index INT NOT NULL,
    emitter_address TEXT NOT NULL,
    event_signature TEXT NOT NULL,
    block_hash TEXT NOT NULL,
    block_number BIGINT NOT NULL,
    decoded_payload JSONB NOT NULL,
    status TEXT NOT NULL DEFAULT 'OBSERVED',
    PRIMARY KEY (id),
    FOREIGN KEY (attempt_id, chain_id, tx_hash) REFERENCES broker.chain_attempts (id, chain_id, tx_hash),
    UNIQUE (chain_id, tx_hash, log_index),
    CHECK (chain_id > 0),
    CHECK (tx_hash ~ '^0x[0-9a-f]{64}$'),
    CHECK (log_index >= 0),
    CHECK (emitter_address ~ '^0x[0-9a-f]{40}$'),
    CHECK (block_hash ~ '^0x[0-9a-f]{64}$'),
    CHECK (block_number >= 0),
    CHECK (status IN ('OBSERVED', 'FINALIZED', 'ORPHANED'))
);

CREATE TABLE broker.chain_poll_cursors (
    chain_id BIGINT,
    stream TEXT,
    last_processed_block BIGINT NOT NULL,
    block_hash TEXT NOT NULL,
    PRIMARY KEY (chain_id, stream),
    CHECK (last_processed_block >= 0),
    CHECK (block_hash ~ '^0x[0-9a-f]{64}$')
);

CREATE INDEX ix_chain_operations_security_id
    ON broker.chain_operations (security_id);

CREATE INDEX ix_chain_attempts_step_id
    ON broker.chain_attempts (step_id);

CREATE INDEX ix_chain_attempts_operation_id
    ON broker.chain_attempts (operation_id);

CREATE INDEX ix_chain_events_attempt_id
    ON broker.chain_events (attempt_id);

GRANT SELECT, INSERT, UPDATE ON
    broker.chain_operations,
    broker.chain_operation_steps,
    broker.chain_attempts,
    broker.chain_events,
    broker.chain_poll_cursors
TO "${broker_db_user}";
