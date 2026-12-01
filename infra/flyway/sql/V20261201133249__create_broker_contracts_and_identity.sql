-- create_broker_contracts_and_identity

CREATE TABLE broker.contract_registrations (
    id UUID DEFAULT gen_random_uuid(),
    security_id UUID NOT NULL REFERENCES broker.securities (id),
    chain_id BIGINT NOT NULL,
    contract_type TEXT NOT NULL,
    contract_address TEXT NOT NULL,
    abi_version TEXT NOT NULL,
    implementation_version TEXT,
    factory_salt TEXT,
    code_hash TEXT,
    deployment_tx_hash TEXT,
    verified_block_hash TEXT,
    status TEXT NOT NULL DEFAULT 'PENDING',
    verified_at TIMESTAMPTZ,
    PRIMARY KEY (id),
    CHECK (status <> 'VERIFIED' OR (verified_block_hash IS NOT NULL AND verified_at IS NOT NULL)),
    CHECK (chain_id > 0),
    CHECK (contract_address ~ '^0x[0-9a-f]{40}$'),
    CHECK (code_hash ~ '^0x[0-9a-f]{64}$'),
    CHECK (deployment_tx_hash ~ '^0x[0-9a-f]{64}$'),
    CHECK (verified_block_hash ~ '^0x[0-9a-f]{64}$'),
    CHECK (status IN ('PENDING', 'VERIFIED', 'FAILED', 'REVOKED'))
);

CREATE TABLE broker.contract_role_bindings (
    id UUID DEFAULT gen_random_uuid(),
    contract_id UUID NOT NULL REFERENCES broker.contract_registrations (id),
    role_type TEXT NOT NULL,
    address TEXT NOT NULL,
    verified_block_hash TEXT,
    PRIMARY KEY (id),
    CHECK (address ~ '^0x[0-9a-f]{40}$'),
    CHECK (verified_block_hash ~ '^0x[0-9a-f]{64}$')
);

CREATE TABLE broker.identity_registrations (
    id UUID DEFAULT gen_random_uuid(),
    security_id UUID NOT NULL REFERENCES broker.securities (id),
    wallet_binding_id UUID NOT NULL REFERENCES broker.wallet_bindings (id),
    identity_address TEXT,
    status TEXT NOT NULL DEFAULT 'PENDING',
    verified_block_hash TEXT,
    verification_record_id UUID NOT NULL REFERENCES broker.investor_verifications (id),
    registered_at TIMESTAMPTZ,
    verified_at TIMESTAMPTZ,
    PRIMARY KEY (id),
    UNIQUE (security_id, wallet_binding_id),
    CHECK (identity_address ~ '^0x[0-9a-f]{40}$'),
    CHECK (status IN ('PENDING', 'REGISTERED', 'VERIFIED', 'FAILED', 'REVOKED')),
    CHECK (verified_block_hash ~ '^0x[0-9a-f]{64}$')
);

CREATE TABLE broker.claim_registrations (
    id UUID DEFAULT gen_random_uuid(),
    identity_registration_id UUID NOT NULL REFERENCES broker.identity_registrations (id),
    claim_topic NUMERIC(78,0) NOT NULL,
    claim_issuer_address TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'PENDING',
    PRIMARY KEY (id),
    CHECK (claim_topic BETWEEN 0 AND 115792089237316195423570985008687907853269984665640564039457584007913129639935),
    CHECK (claim_issuer_address ~ '^0x[0-9a-f]{40}$'),
    CHECK (status IN ('PENDING', 'VERIFIED', 'REVOKED', 'FAILED'))
);

CREATE TABLE broker.token_restriction_actions (
    id UUID DEFAULT gen_random_uuid(),
    security_id UUID NOT NULL REFERENCES broker.securities (id),
    account_id UUID NOT NULL REFERENCES broker.securities_accounts (id),
    restriction_type TEXT NOT NULL,
    quantity NUMERIC(78,0),
    operation_id UUID NOT NULL REFERENCES broker.chain_operations (id),
    reason TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'PENDING',
    requested_by BIGINT NOT NULL REFERENCES broker.users (id),
    PRIMARY KEY (id),
    CHECK (restriction_type NOT IN ('FREEZE_PARTIAL', 'UNFREEZE_PARTIAL') OR (quantity IS NOT NULL AND quantity > 0)),
    CHECK (restriction_type IN ('FREEZE', 'UNFREEZE', 'FREEZE_PARTIAL', 'UNFREEZE_PARTIAL')),
    CHECK (quantity BETWEEN 0 AND 115792089237316195423570985008687907853269984665640564039457584007913129639935),
    CHECK (status IN ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED', 'ON_HOLD'))
);

CREATE TABLE broker.trading_control_actions (
    id UUID DEFAULT gen_random_uuid(),
    security_id UUID NOT NULL REFERENCES broker.securities (id),
    control_type TEXT NOT NULL,
    operation_id UUID NOT NULL REFERENCES broker.chain_operations (id),
    reason TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'PENDING',
    requested_by BIGINT NOT NULL REFERENCES broker.users (id),
    PRIMARY KEY (id),
    CHECK (control_type IN ('SUSPEND', 'RESUME')),
    CHECK (status IN ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED', 'ON_HOLD'))
);

CREATE UNIQUE INDEX uk_contract_registrations_verified
    ON broker.contract_registrations (security_id, chain_id, contract_type) WHERE status = 'VERIFIED';

CREATE INDEX ix_contract_registrations_security_id
    ON broker.contract_registrations (security_id);

CREATE INDEX ix_contract_role_bindings_contract_id
    ON broker.contract_role_bindings (contract_id);

CREATE INDEX ix_identity_registrations_wallet_binding_id
    ON broker.identity_registrations (wallet_binding_id);

CREATE INDEX ix_identity_registrations_verification_record_id
    ON broker.identity_registrations (verification_record_id);

CREATE INDEX ix_claim_registrations_identity_registration_id
    ON broker.claim_registrations (identity_registration_id);

CREATE INDEX ix_token_restriction_actions_security_id
    ON broker.token_restriction_actions (security_id);

CREATE INDEX ix_token_restriction_actions_account_id
    ON broker.token_restriction_actions (account_id);

CREATE INDEX ix_token_restriction_actions_operation_id
    ON broker.token_restriction_actions (operation_id);

CREATE INDEX ix_token_restriction_actions_requested_by
    ON broker.token_restriction_actions (requested_by);

CREATE INDEX ix_trading_control_actions_security_id
    ON broker.trading_control_actions (security_id);

CREATE INDEX ix_trading_control_actions_operation_id
    ON broker.trading_control_actions (operation_id);

CREATE INDEX ix_trading_control_actions_requested_by
    ON broker.trading_control_actions (requested_by);

GRANT SELECT, INSERT, UPDATE ON
    broker.contract_registrations,
    broker.contract_role_bindings,
    broker.identity_registrations,
    broker.claim_registrations,
    broker.token_restriction_actions,
    broker.trading_control_actions
TO "${broker_db_user}";
