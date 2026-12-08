CREATE TABLE mts.user_entities (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE REFERENCES mts.users (login_id) ON UPDATE CASCADE ON DELETE CASCADE,
    display_name TEXT NOT NULL
);

CREATE TABLE mts.user_credentials (
    credential_id TEXT PRIMARY KEY,
    user_entity_user_id TEXT NOT NULL REFERENCES mts.user_entities (id) ON DELETE CASCADE,
    public_key BYTEA NOT NULL,
    signature_count BIGINT NOT NULL CHECK (signature_count >= 0),
    uv_initialized BOOLEAN NOT NULL,
    backup_eligible BOOLEAN NOT NULL,
    authenticator_transports TEXT NOT NULL,
    public_key_credential_type TEXT NOT NULL,
    backup_state BOOLEAN NOT NULL,
    attestation_object BYTEA NOT NULL,
    attestation_client_data_json BYTEA NOT NULL,
    created TIMESTAMPTZ NOT NULL,
    last_used TIMESTAMPTZ NOT NULL,
    label TEXT NOT NULL
);

CREATE INDEX ix_mts_user_credentials_user ON mts.user_credentials (user_entity_user_id);

CREATE TABLE mts.passkey_challenges (
    id UUID PRIMARY KEY,
    user_id BIGINT REFERENCES mts.users (id) ON DELETE CASCADE,
    challenge BYTEA NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX ix_mts_passkey_challenges_expiry ON mts.passkey_challenges (expires_at);

GRANT SELECT, INSERT, UPDATE ON mts.user_entities, mts.user_credentials TO "${mts_db_user}";
GRANT SELECT, INSERT, DELETE ON mts.passkey_challenges TO "${mts_db_user}";
