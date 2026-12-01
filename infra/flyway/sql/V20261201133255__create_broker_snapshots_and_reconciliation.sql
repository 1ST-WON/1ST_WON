-- create_broker_snapshots_and_reconciliation

CREATE TABLE broker.ledger_snapshots (
    id UUID DEFAULT gen_random_uuid(),
    security_id UUID NOT NULL REFERENCES broker.securities (id),
    block_hash TEXT NOT NULL,
    block_number BIGINT NOT NULL,
    ledger_version BIGINT NOT NULL DEFAULT 0,
    total_supply NUMERIC(78,0) NOT NULL,
    cumulative_burned NUMERIC(78,0) NOT NULL DEFAULT 0,
    PRIMARY KEY (id),
    UNIQUE (id, security_id),
    CHECK (block_hash ~ '^0x[0-9a-f]{64}$'),
    CHECK (block_number >= 0),
    CHECK (ledger_version >= 0),
    CHECK (total_supply BETWEEN 0 AND 115792089237316195423570985008687907853269984665640564039457584007913129639935),
    CHECK (cumulative_burned BETWEEN 0 AND 115792089237316195423570985008687907853269984665640564039457584007913129639935)
);

CREATE TABLE broker.snapshot_balances (
    snapshot_id UUID REFERENCES broker.ledger_snapshots (id),
    account_id UUID REFERENCES broker.securities_accounts (id),
    chain_quantity NUMERIC(78,0) NOT NULL,
    ledger_quantity NUMERIC(78,0) NOT NULL,
    pending_db_delta NUMERIC(78,0) NOT NULL,
    PRIMARY KEY (snapshot_id, account_id),
    CHECK (chain_quantity BETWEEN 0 AND 115792089237316195423570985008687907853269984665640564039457584007913129639935),
    CHECK (ledger_quantity BETWEEN 0 AND 115792089237316195423570985008687907853269984665640564039457584007913129639935),
    CHECK (pending_db_delta BETWEEN -115792089237316195423570985008687907853269984665640564039457584007913129639935 AND 115792089237316195423570985008687907853269984665640564039457584007913129639935)
);

CREATE TABLE broker.reconciliation_cases (
    id UUID DEFAULT gen_random_uuid(),
    operation_id UUID NOT NULL REFERENCES broker.chain_operations (id),
    snapshot_id UUID NOT NULL REFERENCES broker.ledger_snapshots (id),
    status TEXT NOT NULL DEFAULT 'OPEN',
    difference_code TEXT NOT NULL,
    mismatch_details JSONB NOT NULL,
    resolved_at TIMESTAMPTZ,
    PRIMARY KEY (id),
    CHECK (status IN ('OPEN', 'INVESTIGATING', 'RETRY_PENDING', 'RESOLVED', 'ON_HOLD'))
);

CREATE TABLE broker.reconciliation_actions (
    id UUID DEFAULT gen_random_uuid(),
    case_id UUID NOT NULL REFERENCES broker.reconciliation_cases (id),
    actor_id BIGINT NOT NULL REFERENCES broker.users (id),
    action TEXT NOT NULL,
    reason TEXT NOT NULL,
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (id)
);

CREATE INDEX ix_ledger_snapshots_security_id
    ON broker.ledger_snapshots (security_id);

CREATE INDEX ix_reconciliation_cases_operation_id
    ON broker.reconciliation_cases (operation_id);

CREATE INDEX ix_reconciliation_cases_snapshot_id
    ON broker.reconciliation_cases (snapshot_id);

CREATE INDEX ix_reconciliation_actions_case_id
    ON broker.reconciliation_actions (case_id);

CREATE INDEX ix_reconciliation_actions_actor_id
    ON broker.reconciliation_actions (actor_id);

GRANT SELECT, INSERT ON
    broker.ledger_snapshots,
    broker.snapshot_balances,
    broker.reconciliation_actions
TO "${broker_db_user}";

GRANT SELECT, INSERT, UPDATE ON
    broker.reconciliation_cases
TO "${broker_db_user}";
