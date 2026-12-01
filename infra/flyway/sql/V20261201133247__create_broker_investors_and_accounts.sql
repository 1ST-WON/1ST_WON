-- create_broker_investors_and_accounts

CREATE TABLE broker.investors (
    id UUID DEFAULT gen_random_uuid(),
    status TEXT NOT NULL DEFAULT 'PENDING',
    identity_record_ref TEXT,
    mts_user_id BIGINT,
    PRIMARY KEY (id),
    UNIQUE (mts_user_id),
    CHECK (status IN ('PENDING', 'ACTIVE', 'SUSPENDED'))
);

CREATE TABLE broker.institutions (
    id UUID DEFAULT gen_random_uuid(),
    institution_code TEXT NOT NULL,
    PRIMARY KEY (id),
    UNIQUE (institution_code)
);

CREATE TABLE broker.securities_accounts (
    id UUID DEFAULT gen_random_uuid(),
    investor_id UUID NOT NULL REFERENCES broker.investors (id),
    institution_id UUID NOT NULL REFERENCES broker.institutions (id),
    status TEXT NOT NULL DEFAULT 'PENDING',
    subscription_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    trading_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    PRIMARY KEY (id),
    CHECK (status IN ('PENDING', 'ACTIVE', 'SUSPENDED', 'CLOSED'))
);

CREATE TABLE broker.investor_verifications (
    id UUID DEFAULT gen_random_uuid(),
    investor_id UUID NOT NULL REFERENCES broker.investors (id),
    verification_type TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'PENDING',
    verified_by BIGINT REFERENCES broker.users (id),
    verified_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ,
    PRIMARY KEY (id),
    CHECK (status IN ('PENDING', 'VERIFIED', 'REJECTED', 'EXPIRED', 'REVOKED'))
);

CREATE TABLE broker.wallet_bindings (
    id UUID DEFAULT gen_random_uuid(),
    account_id UUID NOT NULL REFERENCES broker.securities_accounts (id),
    chain_id BIGINT NOT NULL,
    wallet_address TEXT NOT NULL,
    valid_from TIMESTAMPTZ NOT NULL,
    valid_to TIMESTAMPTZ,
    status TEXT NOT NULL DEFAULT 'ACTIVE',
    PRIMARY KEY (id),
    CHECK (valid_to IS NULL OR valid_to >= valid_from),
    CHECK ((status = 'ACTIVE') = (valid_to IS NULL)),
    CHECK (chain_id > 0),
    CHECK (wallet_address ~ '^0x[0-9a-f]{40}$'),
    CHECK (status IN ('ACTIVE', 'REVOKED'))
);

CREATE INDEX ix_securities_accounts_investor_id
    ON broker.securities_accounts (investor_id);

CREATE INDEX ix_securities_accounts_institution_id
    ON broker.securities_accounts (institution_id);

CREATE INDEX ix_investor_verifications_investor_id
    ON broker.investor_verifications (investor_id);

CREATE INDEX ix_investor_verifications_verified_by
    ON broker.investor_verifications (verified_by);

CREATE UNIQUE INDEX uk_wallet_bindings_active_account
    ON broker.wallet_bindings (account_id, chain_id) WHERE valid_to IS NULL;

CREATE UNIQUE INDEX uk_wallet_bindings_active_address
    ON broker.wallet_bindings (chain_id, wallet_address) WHERE valid_to IS NULL;

CREATE INDEX ix_wallet_bindings_account_id
    ON broker.wallet_bindings (account_id);

GRANT SELECT, INSERT, UPDATE ON
    broker.investors,
    broker.institutions,
    broker.securities_accounts,
    broker.investor_verifications,
    broker.wallet_bindings
TO "${broker_db_user}";
