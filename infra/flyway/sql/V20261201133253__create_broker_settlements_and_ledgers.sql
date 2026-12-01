-- create_broker_settlements_and_ledgers

CREATE TABLE broker.cash_settlements (
    id UUID DEFAULT gen_random_uuid(),
    execution_id UUID NOT NULL REFERENCES broker.executions (id),
    gross_amount NUMERIC(19,0) NOT NULL,
    buy_fee NUMERIC(19,0) NOT NULL,
    sell_fee NUMERIC(19,0) NOT NULL,
    status TEXT NOT NULL DEFAULT 'PENDING',
    settled_at TIMESTAMPTZ,
    PRIMARY KEY (id),
    UNIQUE (execution_id),
    CHECK (gross_amount BETWEEN 0 AND 9999999999999999999),
    CHECK (buy_fee BETWEEN 0 AND 9999999999999999999),
    CHECK (sell_fee BETWEEN 0 AND 9999999999999999999),
    CHECK (status IN ('PENDING', 'RESERVED', 'SETTLED', 'FAILED', 'RELEASED'))
);

CREATE TABLE broker.cash_balances (
    account_id UUID REFERENCES broker.securities_accounts (id),
    confirmed_amount NUMERIC(19,0) NOT NULL DEFAULT 0,
    reserved_amount NUMERIC(19,0) NOT NULL DEFAULT 0,
    version BIGINT NOT NULL DEFAULT 0,
    PRIMARY KEY (account_id),
    CHECK (confirmed_amount >= reserved_amount),
    CHECK (confirmed_amount BETWEEN 0 AND 9999999999999999999),
    CHECK (reserved_amount BETWEEN 0 AND 9999999999999999999),
    CHECK (version >= 0)
);

CREATE TABLE broker.cash_ledger_entries (
    id UUID DEFAULT gen_random_uuid(),
    account_id UUID NOT NULL REFERENCES broker.securities_accounts (id),
    cash_settlement_id UUID REFERENCES broker.cash_settlements (id),
    source_type TEXT NOT NULL,
    source_id UUID NOT NULL,
    entry_type TEXT NOT NULL,
    signed_amount NUMERIC(19,0) NOT NULL,
    posted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (id),
    CHECK (signed_amount BETWEEN -9999999999999999999 AND 9999999999999999999)
);

CREATE TABLE broker.positions (
    account_id UUID REFERENCES broker.securities_accounts (id),
    security_id UUID REFERENCES broker.securities (id),
    confirmed_quantity NUMERIC(78,0) NOT NULL DEFAULT 0,
    reserved_quantity NUMERIC(78,0) NOT NULL DEFAULT 0,
    ledger_version BIGINT NOT NULL DEFAULT 0,
    PRIMARY KEY (account_id, security_id),
    CHECK (confirmed_quantity >= reserved_quantity),
    CHECK (confirmed_quantity BETWEEN 0 AND 115792089237316195423570985008687907853269984665640564039457584007913129639935),
    CHECK (reserved_quantity BETWEEN 0 AND 115792089237316195423570985008687907853269984665640564039457584007913129639935),
    CHECK (ledger_version >= 0)
);

CREATE TABLE broker.rights_ledger_entries (
    id UUID DEFAULT gen_random_uuid(),
    account_id UUID NOT NULL REFERENCES broker.securities_accounts (id),
    security_id UUID NOT NULL REFERENCES broker.securities (id),
    operation_id UUID NOT NULL REFERENCES broker.chain_operations (id),
    tx_hash TEXT NOT NULL,
    log_index INT NOT NULL,
    signed_quantity NUMERIC(78,0) NOT NULL,
    ledger_version BIGINT NOT NULL DEFAULT 0,
    posted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    entry_type TEXT NOT NULL,
    PRIMARY KEY (id),
    UNIQUE (operation_id, account_id, entry_type),
    CHECK ((entry_type IN ('BUY', 'ISSUE') AND signed_quantity > 0) OR (entry_type IN ('SELL', 'BURN') AND signed_quantity < 0)),
    CHECK (entry_type IN ('ISSUE', 'BUY', 'SELL', 'BURN')),
    CHECK (tx_hash ~ '^0x[0-9a-f]{64}$'),
    CHECK (log_index >= 0),
    CHECK (signed_quantity BETWEEN -115792089237316195423570985008687907853269984665640564039457584007913129639935 AND 115792089237316195423570985008687907853269984665640564039457584007913129639935),
    CHECK (ledger_version >= 0)
);

CREATE INDEX ix_cash_ledger_entries_account_id
    ON broker.cash_ledger_entries (account_id);

CREATE INDEX ix_cash_ledger_entries_cash_settlement_id
    ON broker.cash_ledger_entries (cash_settlement_id);

CREATE INDEX ix_rights_ledger_entries_account_id
    ON broker.rights_ledger_entries (account_id);

CREATE INDEX ix_rights_ledger_entries_security_id
    ON broker.rights_ledger_entries (security_id);

GRANT SELECT, INSERT, UPDATE ON
    broker.cash_settlements,
    broker.cash_balances,
    broker.positions
TO "${broker_db_user}";

GRANT SELECT, INSERT ON
    broker.cash_ledger_entries,
    broker.rights_ledger_entries
TO "${broker_db_user}";
