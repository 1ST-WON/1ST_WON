-- create_broker_subscriptions_and_issuance

CREATE TABLE broker.disclosure_acks (
    id UUID DEFAULT gen_random_uuid(),
    account_id UUID NOT NULL REFERENCES broker.securities_accounts (id),
    offering_id UUID NOT NULL REFERENCES broker.offerings (id),
    disclosure_version INT NOT NULL,
    acknowledged_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (id),
    UNIQUE (id, account_id, offering_id),
    CHECK (disclosure_version >= 0)
);

CREATE TABLE broker.subscriptions (
    id UUID DEFAULT gen_random_uuid(),
    account_id UUID NOT NULL REFERENCES broker.securities_accounts (id),
    offering_id UUID NOT NULL REFERENCES broker.offerings (id),
    acknowledgment_id UUID NOT NULL,
    quantity NUMERIC(78,0) NOT NULL,
    required_margin NUMERIC(19,0) NOT NULL,
    received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    status TEXT NOT NULL DEFAULT 'RECEIVED',
    PRIMARY KEY (id),
    FOREIGN KEY (acknowledgment_id, account_id, offering_id) REFERENCES broker.disclosure_acks (id, account_id, offering_id),
    CHECK (quantity BETWEEN 1 AND 115792089237316195423570985008687907853269984665640564039457584007913129639935),
    CHECK (required_margin BETWEEN 0 AND 9999999999999999999),
    CHECK (status IN ('RECEIVED', 'VALID', 'INVALID', 'ALLOCATED', 'NOT_ALLOCATED', 'COMPLETED', 'CANCELLED'))
);

CREATE TABLE broker.allocation_runs (
    id UUID DEFAULT gen_random_uuid(),
    offering_id UUID NOT NULL REFERENCES broker.offerings (id),
    version BIGINT NOT NULL DEFAULT 0,
    valid_total NUMERIC(78,0) NOT NULL DEFAULT 0,
    allocated_total NUMERIC(78,0) NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'PENDING',
    PRIMARY KEY (id),
    CHECK (allocated_total <= valid_total),
    CHECK (version >= 0),
    CHECK (valid_total BETWEEN 0 AND 115792089237316195423570985008687907853269984665640564039457584007913129639935),
    CHECK (allocated_total BETWEEN 0 AND 115792089237316195423570985008687907853269984665640564039457584007913129639935),
    CHECK (status IN ('PENDING', 'PROCESSING', 'CONFIRMED', 'FAILED'))
);

CREATE TABLE broker.allocation_lines (
    id UUID DEFAULT gen_random_uuid(),
    allocation_run_id UUID NOT NULL REFERENCES broker.allocation_runs (id),
    subscription_id UUID NOT NULL REFERENCES broker.subscriptions (id),
    allocated_quantity NUMERIC(78,0) NOT NULL,
    PRIMARY KEY (id),
    UNIQUE (allocation_run_id, subscription_id),
    UNIQUE (id, allocation_run_id),
    CHECK (allocated_quantity BETWEEN 0 AND 115792089237316195423570985008687907853269984665640564039457584007913129639935)
);

CREATE TABLE broker.subscription_payments (
    id UUID DEFAULT gen_random_uuid(),
    allocation_run_id UUID NOT NULL REFERENCES broker.allocation_runs (id),
    allocation_line_id UUID NOT NULL,
    valid_paid_quantity NUMERIC(78,0) NOT NULL DEFAULT 0,
    paid_amount NUMERIC(19,0) NOT NULL DEFAULT 0,
    refunded_amount NUMERIC(19,0) NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'PENDING',
    PRIMARY KEY (id),
    FOREIGN KEY (allocation_line_id, allocation_run_id) REFERENCES broker.allocation_lines (id, allocation_run_id),
    CHECK (valid_paid_quantity BETWEEN 0 AND 115792089237316195423570985008687907853269984665640564039457584007913129639935),
    CHECK (paid_amount BETWEEN 0 AND 9999999999999999999),
    CHECK (refunded_amount BETWEEN 0 AND 9999999999999999999),
    CHECK (status IN ('PENDING', 'RESERVED', 'PAID', 'REFUNDED', 'PARTIALLY_REFUNDED', 'FAILED'))
);

CREATE TABLE broker.payment_reconciliation_runs (
    id UUID DEFAULT gen_random_uuid(),
    allocation_run_id UUID NOT NULL REFERENCES broker.allocation_runs (id),
    valid_paid_quantity NUMERIC(78,0) NOT NULL DEFAULT 0,
    refunded_amount NUMERIC(19,0) NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'PENDING',
    completed_at TIMESTAMPTZ,
    PRIMARY KEY (id),
    UNIQUE (allocation_run_id),
    UNIQUE (id, allocation_run_id),
    CHECK (valid_paid_quantity BETWEEN 0 AND 115792089237316195423570985008687907853269984665640564039457584007913129639935),
    CHECK (refunded_amount BETWEEN 0 AND 9999999999999999999),
    CHECK (status IN ('PENDING', 'PROCESSING', 'CONFIRMED', 'FAILED'))
);

CREATE TABLE broker.electronic_registrations (
    id UUID DEFAULT gen_random_uuid(),
    allocation_run_id UUID NOT NULL REFERENCES broker.allocation_runs (id),
    external_reference TEXT,
    approved_quantity NUMERIC(78,0),
    status TEXT NOT NULL DEFAULT 'REQUESTED',
    payment_reconciliation_id UUID NOT NULL,
    PRIMARY KEY (id),
    FOREIGN KEY (payment_reconciliation_id, allocation_run_id) REFERENCES broker.payment_reconciliation_runs (id, allocation_run_id),
    UNIQUE (id, allocation_run_id),
    CHECK (approved_quantity BETWEEN 0 AND 115792089237316195423570985008687907853269984665640564039457584007913129639935),
    CHECK (status IN ('REQUESTED', 'APPROVED', 'REJECTED'))
);

CREATE TABLE broker.initial_issuances (
    id UUID DEFAULT gen_random_uuid(),
    security_id UUID NOT NULL REFERENCES broker.securities (id),
    registration_id UUID NOT NULL,
    manifest_hash TEXT,
    approved_total NUMERIC(78,0) NOT NULL,
    status TEXT NOT NULL DEFAULT 'PENDING',
    allocation_run_id UUID NOT NULL REFERENCES broker.allocation_runs (id),
    phase TEXT NOT NULL DEFAULT 'VALIDATE',
    ledger_status TEXT NOT NULL DEFAULT 'PENDING',
    issued_at TIMESTAMPTZ,
    reconciled_at TIMESTAMPTZ,
    PRIMARY KEY (id),
    UNIQUE (security_id),
    UNIQUE (registration_id),
    FOREIGN KEY (registration_id, allocation_run_id) REFERENCES broker.electronic_registrations (id, allocation_run_id),
    CHECK (manifest_hash ~ '^0x[0-9a-f]{64}$'),
    CHECK (approved_total BETWEEN 0 AND 115792089237316195423570985008687907853269984665640564039457584007913129639935),
    CHECK (status IN ('PENDING', 'WAITING_APPROVAL', 'PROCESSING', 'RECONCILING', 'COMPLETED', 'FAILED', 'ON_HOLD')),
    CHECK (phase IN ('VALIDATE', 'OWNER_APPROVAL', 'REGISTER', 'APPROVE_ALLOWANCE', 'UNPAUSE', 'ISSUE', 'TRANSFER', 'PAUSE', 'REDEEM', 'VERIFY_EVENT', 'APPLY_LEDGER', 'RECONCILE')),
    CHECK (ledger_status IN ('PENDING', 'APPLYING', 'APPLIED', 'FAILED', 'MISMATCH'))
);

CREATE TABLE broker.issuance_manifest_lines (
    id UUID DEFAULT gen_random_uuid(),
    issuance_id UUID NOT NULL REFERENCES broker.initial_issuances (id),
    account_id UUID NOT NULL REFERENCES broker.securities_accounts (id),
    wallet_address TEXT NOT NULL,
    quantity NUMERIC(78,0) NOT NULL,
    PRIMARY KEY (id),
    UNIQUE (issuance_id, wallet_address),
    CHECK (wallet_address ~ '^0x[0-9a-f]{40}$'),
    CHECK (quantity BETWEEN 1 AND 115792089237316195423570985008687907853269984665640564039457584007913129639935)
);

CREATE TABLE broker.owner_approvals (
    id UUID DEFAULT gen_random_uuid(),
    operation_id UUID NOT NULL REFERENCES broker.chain_operations (id),
    manifest_hash TEXT NOT NULL,
    signer_address TEXT NOT NULL,
    tx_hash TEXT,
    status TEXT NOT NULL DEFAULT 'PENDING',
    verified_block_hash TEXT,
    verified_at TIMESTAMPTZ,
    PRIMARY KEY (id),
    CHECK (status <> 'VERIFIED' OR (tx_hash IS NOT NULL AND verified_block_hash IS NOT NULL AND verified_at IS NOT NULL)),
    CHECK (manifest_hash ~ '^0x[0-9a-f]{64}$'),
    CHECK (signer_address ~ '^0x[0-9a-f]{40}$'),
    CHECK (tx_hash ~ '^0x[0-9a-f]{64}$'),
    CHECK (status IN ('PENDING', 'VERIFIED', 'REJECTED')),
    CHECK (verified_block_hash ~ '^0x[0-9a-f]{64}$')
);

CREATE TABLE broker.funding_payouts (
    id UUID DEFAULT gen_random_uuid(),
    issuance_id UUID NOT NULL REFERENCES broker.initial_issuances (id),
    gross_amount NUMERIC(19,0) NOT NULL,
    fee_amount NUMERIC(19,0) NOT NULL,
    paid_amount NUMERIC(19,0) NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'PENDING',
    PRIMARY KEY (id),
    UNIQUE (issuance_id),
    CHECK (gross_amount BETWEEN 0 AND 9999999999999999999),
    CHECK (fee_amount BETWEEN 0 AND 9999999999999999999),
    CHECK (paid_amount BETWEEN 0 AND 9999999999999999999),
    CHECK (status IN ('PENDING', 'PROCESSING', 'PAID', 'FAILED'))
);

CREATE INDEX ix_disclosure_acks_account_id
    ON broker.disclosure_acks (account_id);

CREATE INDEX ix_disclosure_acks_offering_id
    ON broker.disclosure_acks (offering_id);

CREATE INDEX ix_subscriptions_account_id
    ON broker.subscriptions (account_id);

CREATE INDEX ix_subscriptions_offering_id
    ON broker.subscriptions (offering_id);

CREATE INDEX ix_subscriptions_acknowledgment_id
    ON broker.subscriptions (acknowledgment_id);

CREATE INDEX ix_allocation_runs_offering_id
    ON broker.allocation_runs (offering_id);

CREATE INDEX ix_allocation_lines_subscription_id
    ON broker.allocation_lines (subscription_id);

CREATE INDEX ix_subscription_payments_allocation_run_id
    ON broker.subscription_payments (allocation_run_id);

CREATE INDEX ix_electronic_registrations_allocation_run_id
    ON broker.electronic_registrations (allocation_run_id);

CREATE INDEX ix_initial_issuances_allocation_run_id
    ON broker.initial_issuances (allocation_run_id);

CREATE INDEX ix_issuance_manifest_lines_account_id
    ON broker.issuance_manifest_lines (account_id);

CREATE INDEX ix_owner_approvals_operation_id
    ON broker.owner_approvals (operation_id);

GRANT SELECT, INSERT ON
    broker.disclosure_acks,
    broker.issuance_manifest_lines
TO "${broker_db_user}";

GRANT SELECT, INSERT, UPDATE ON
    broker.subscriptions,
    broker.allocation_runs,
    broker.allocation_lines,
    broker.subscription_payments,
    broker.payment_reconciliation_runs,
    broker.electronic_registrations,
    broker.initial_issuances,
    broker.owner_approvals,
    broker.funding_payouts
TO "${broker_db_user}";
