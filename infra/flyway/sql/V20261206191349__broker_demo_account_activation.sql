ALTER TABLE broker.securities_accounts
    ADD COLUMN demo_activation_due_at TIMESTAMPTZ;

CREATE INDEX ix_demo_account_activation_due
    ON broker.securities_accounts (demo_activation_due_at, id)
    WHERE status = 'PENDING' AND demo_activation_due_at IS NOT NULL;
