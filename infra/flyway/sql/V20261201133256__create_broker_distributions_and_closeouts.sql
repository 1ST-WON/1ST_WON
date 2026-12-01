-- create_broker_distributions_and_closeouts

CREATE TABLE broker.performance_reports (
    id UUID DEFAULT gen_random_uuid(),
    external_project_id UUID NOT NULL,
    period_start DATE NOT NULL,
    period_end DATE NOT NULL,
    review_status TEXT NOT NULL DEFAULT 'SUBMITTED',
    summary TEXT NOT NULL,
    reason TEXT,
    submitted_at TIMESTAMPTZ NOT NULL,
    PRIMARY KEY (id),
    CHECK (period_end >= period_start),
    CHECK (review_status IN ('SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'REJECTED'))
);

CREATE TABLE broker.report_document_refs (
    report_id UUID REFERENCES broker.performance_reports (id),
    external_document_id UUID,
    version INT NOT NULL DEFAULT 0,
    object_ref TEXT NOT NULL,
    checksum TEXT NOT NULL,
    PRIMARY KEY (report_id, external_document_id),
    CHECK (version >= 0),
    CHECK (checksum ~ '^(0x)?[0-9a-f]{64}$')
);

CREATE TABLE broker.distribution_rounds (
    id UUID DEFAULT gen_random_uuid(),
    security_id UUID NOT NULL REFERENCES broker.securities (id),
    report_id UUID NOT NULL REFERENCES broker.performance_reports (id),
    snapshot_id UUID NOT NULL,
    record_at TIMESTAMPTZ NOT NULL,
    timezone TEXT NOT NULL,
    distributable_amount NUMERIC(19,0) NOT NULL,
    investor_share_bps INT NOT NULL,
    status TEXT NOT NULL DEFAULT 'PENDING',
    version BIGINT NOT NULL DEFAULT 0,
    PRIMARY KEY (id),
    FOREIGN KEY (snapshot_id, security_id) REFERENCES broker.ledger_snapshots (id, security_id),
    CHECK (distributable_amount BETWEEN 0 AND 9999999999999999999),
    CHECK (investor_share_bps BETWEEN 0 AND 10000),
    CHECK (status IN ('PENDING', 'CALCULATED', 'CONFIRMED', 'PAYING', 'COMPLETED', 'ON_HOLD')),
    CHECK (version >= 0)
);

CREATE TABLE broker.distribution_lines (
    id UUID DEFAULT gen_random_uuid(),
    round_id UUID NOT NULL REFERENCES broker.distribution_rounds (id),
    account_id UUID NOT NULL REFERENCES broker.securities_accounts (id),
    eligible_quantity NUMERIC(78,0) NOT NULL,
    payable_amount NUMERIC(19,0) NOT NULL,
    status TEXT NOT NULL DEFAULT 'PENDING',
    PRIMARY KEY (id),
    UNIQUE (round_id, account_id),
    CHECK (status <> 'ZERO_AMOUNT' OR payable_amount = 0),
    CHECK (eligible_quantity BETWEEN 0 AND 115792089237316195423570985008687907853269984665640564039457584007913129639935),
    CHECK (payable_amount BETWEEN 0 AND 9999999999999999999),
    CHECK (status IN ('PENDING', 'PAID', 'ZERO_AMOUNT', 'FAILED'))
);

CREATE TABLE broker.payout_requests (
    id UUID DEFAULT gen_random_uuid(),
    round_id UUID NOT NULL REFERENCES broker.distribution_rounds (id),
    requested_by UUID NOT NULL,
    status TEXT NOT NULL DEFAULT 'REQUESTED',
    PRIMARY KEY (id),
    UNIQUE (round_id),
    CHECK (status IN ('REQUESTED', 'PROCESSING', 'COMPLETED', 'FAILED'))
);

CREATE TABLE broker.distribution_payments (
    id UUID DEFAULT gen_random_uuid(),
    line_id UUID NOT NULL REFERENCES broker.distribution_lines (id),
    mock_payment_reference TEXT,
    paid_amount NUMERIC(19,0) NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'PENDING',
    PRIMARY KEY (id),
    CHECK (status <> 'PAID' OR (mock_payment_reference IS NOT NULL AND paid_amount > 0)),
    CHECK (paid_amount BETWEEN 0 AND 9999999999999999999),
    CHECK (status IN ('PENDING', 'PROCESSING', 'PAID', 'FAILED'))
);

CREATE TABLE broker.closeouts (
    id UUID DEFAULT gen_random_uuid(),
    security_id UUID NOT NULL REFERENCES broker.securities (id),
    snapshot_id UUID,
    manifest_hash TEXT,
    approved_total NUMERIC(78,0),
    status TEXT NOT NULL DEFAULT 'PREPARING',
    completed_at TIMESTAMPTZ,
    ledger_status TEXT NOT NULL DEFAULT 'PENDING',
    PRIMARY KEY (id),
    UNIQUE (security_id),
    FOREIGN KEY (snapshot_id, security_id) REFERENCES broker.ledger_snapshots (id, security_id),
    CHECK (status <> 'COMPLETED' OR (snapshot_id IS NOT NULL AND completed_at IS NOT NULL)),
    CHECK (manifest_hash ~ '^0x[0-9a-f]{64}$'),
    CHECK (approved_total BETWEEN 0 AND 115792089237316195423570985008687907853269984665640564039457584007913129639935),
    CHECK (status IN ('PREPARING', 'BLOCKED', 'PAUSING', 'WAITING_APPROVAL', 'REDEEMING', 'RECONCILING', 'COMPLETED', 'FAILED')),
    CHECK (ledger_status IN ('PENDING', 'APPLYING', 'APPLIED', 'FAILED', 'MISMATCH'))
);

CREATE TABLE broker.redemption_manifest_lines (
    id UUID DEFAULT gen_random_uuid(),
    closeout_id UUID NOT NULL REFERENCES broker.closeouts (id),
    account_id UUID NOT NULL REFERENCES broker.securities_accounts (id),
    wallet_address TEXT NOT NULL,
    quantity NUMERIC(78,0) NOT NULL,
    PRIMARY KEY (id),
    UNIQUE (closeout_id, wallet_address),
    CHECK (wallet_address ~ '^0x[0-9a-f]{40}$'),
    CHECK (quantity BETWEEN 1 AND 115792089237316195423570985008687907853269984665640564039457584007913129639935)
);

CREATE INDEX ix_distribution_rounds_security_id
    ON broker.distribution_rounds (security_id);

CREATE INDEX ix_distribution_rounds_report_id
    ON broker.distribution_rounds (report_id);

CREATE INDEX ix_distribution_lines_account_id
    ON broker.distribution_lines (account_id);

CREATE UNIQUE INDEX uk_distribution_payments_paid_line
    ON broker.distribution_payments (line_id) WHERE status = 'PAID';

CREATE INDEX ix_distribution_payments_line_id
    ON broker.distribution_payments (line_id);

CREATE INDEX ix_redemption_manifest_lines_account_id
    ON broker.redemption_manifest_lines (account_id);

GRANT SELECT, INSERT, UPDATE ON
    broker.performance_reports,
    broker.distribution_rounds,
    broker.distribution_lines,
    broker.payout_requests,
    broker.distribution_payments,
    broker.closeouts
TO "${broker_db_user}";

GRANT SELECT, INSERT ON
    broker.report_document_refs,
    broker.redemption_manifest_lines
TO "${broker_db_user}";
