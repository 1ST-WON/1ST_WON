-- extend_service_accounts

ALTER TABLE broker.users
    ADD COLUMN name TEXT,
    ADD COLUMN created_at TIMESTAMPTZ;

-- 기존 직원의 실제 가입 시각을 알 수 없으므로 신규 행에만 기본값을 적용한다.
ALTER TABLE broker.users ALTER COLUMN created_at SET DEFAULT now();

CREATE TABLE issuer.sessions (
    id UUID DEFAULT gen_random_uuid(),
    user_id BIGINT NOT NULL REFERENCES issuer.users (id),
    token_hash TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'ACTIVE',
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (id),
    UNIQUE (token_hash),
    CHECK (expires_at > created_at),
    CHECK (token_hash ~ '^(0x)?[0-9a-f]{64}$'),
    CHECK (status IN ('ACTIVE', 'REVOKED', 'EXPIRED'))
);

CREATE TABLE broker.sessions (
    id UUID DEFAULT gen_random_uuid(),
    user_id BIGINT NOT NULL REFERENCES broker.users (id),
    token_hash TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'ACTIVE',
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (id),
    UNIQUE (token_hash),
    CHECK (expires_at > created_at),
    CHECK (token_hash ~ '^(0x)?[0-9a-f]{64}$'),
    CHECK (status IN ('ACTIVE', 'REVOKED', 'EXPIRED'))
);

CREATE TABLE mts.sessions (
    id UUID DEFAULT gen_random_uuid(),
    user_id BIGINT NOT NULL REFERENCES mts.users (id),
    token_hash TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'ACTIVE',
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (id),
    UNIQUE (token_hash),
    CHECK (expires_at > created_at),
    CHECK (token_hash ~ '^(0x)?[0-9a-f]{64}$'),
    CHECK (status IN ('ACTIVE', 'REVOKED', 'EXPIRED'))
);

CREATE INDEX ix_sessions_user_id
    ON issuer.sessions (user_id);

CREATE INDEX ix_sessions_user_id
    ON broker.sessions (user_id);

CREATE INDEX ix_sessions_user_id
    ON mts.sessions (user_id);

GRANT SELECT, INSERT, UPDATE ON
    mts.sessions
TO "${mts_db_user}";

GRANT SELECT, INSERT, UPDATE ON
    issuer.sessions
TO "${issuer_db_user}";

GRANT SELECT, INSERT, UPDATE ON
    broker.sessions
TO "${broker_db_user}";
